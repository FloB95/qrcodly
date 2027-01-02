import 'reflect-metadata';

jest.mock('@/core/config/env', () => ({
	env: {
		...jest.requireActual('@/core/config/env').env,
		GOOGLE_ADS_SIGNUP_CONVERSION_ACTION_ID: '123456',
	},
}));

import { type User } from '@clerk/fastify';
import { mock, type MockProxy } from 'jest-mock-extended';
import { type Logger } from '@/core/logging';
import { type ClerkUserInfoService } from '@/core/services/clerk-user-info.service';
import { type GoogleAdsConversionReporter } from '@/libs/google-data-manager';
import { ReportSignupAdConversionsUseCase } from '../report-signup-ad-conversions.use-case';

const NOW = new Date('2027-01-10T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const CREATED_AT = NOW.getTime() - 2 * DAY_MS;

const CLICK = { type: 'gclid', id: 'Cj0KCQiA_example-gclid' };

const user = (overrides: Partial<User> = {}) =>
	({
		id: 'user_1',
		createdAt: CREATED_AT,
		unsafeMetadata: { locale: 'de', adClick: CLICK },
		privateMetadata: {},
		...overrides,
	}) as User;

describe('ReportSignupAdConversionsUseCase', () => {
	let clerkUsers: MockProxy<ClerkUserInfoService>;
	let reporter: MockProxy<GoogleAdsConversionReporter>;
	let logger: MockProxy<Logger>;
	let useCase: ReportSignupAdConversionsUseCase;

	const run = async (...users: User[]) => {
		clerkUsers.listUsersCreatedSince.mockResolvedValue(users);
		await useCase.execute(NOW);
	};

	beforeEach(() => {
		clerkUsers = mock<ClerkUserInfoService>();
		reporter = mock<GoogleAdsConversionReporter>();
		logger = mock<Logger>();
		reporter.isEnabled.mockReturnValue(true);
		reporter.settle.mockResolvedValue(null);
		useCase = new ReportSignupAdConversionsUseCase(clerkUsers, reporter, logger);
	});

	it('does nothing while reporting is not configured', async () => {
		reporter.isEnabled.mockReturnValue(false);

		await run(user());

		expect(reporter.isEnabled).toHaveBeenCalledWith('123456');
		expect(clerkUsers.listUsersCreatedSince).not.toHaveBeenCalled();
		expect(reporter.settle).not.toHaveBeenCalled();
	});

	it('looks at the users created in the last 14 days', async () => {
		await run();

		expect(clerkUsers.listUsersCreatedSince).toHaveBeenCalledWith(
			new Date(NOW.getTime() - 14 * DAY_MS),
		);
	});

	it.each([
		['without an ad click', { unsafeMetadata: { locale: 'de' } }],
		[
			'with a malformed ad click',
			{ unsafeMetadata: { adClick: { type: 'gclid', id: '<script>' } } },
		],
		[
			'with an ad click of an unknown kind',
			{ unsafeMetadata: { adClick: { ...CLICK, type: 'fbclid' } } },
		],
		[
			'whose report is settled, even when the browser set a click again',
			{ privateMetadata: { signupAdConversion: { status: 'reported' } } },
		],
	])('ignores a sign-up %s', async (_, overrides) => {
		await run(user(overrides));

		expect(reporter.settle).not.toHaveBeenCalled();
		expect(clerkUsers.updateUserMetadata).not.toHaveBeenCalled();
	});

	describe('a sign-up with an ad click', () => {
		it('is passed to the reporter with the user as transaction and the time of the sign-up', async () => {
			await run(user());

			expect(reporter.settle).toHaveBeenCalledWith(
				{
					conversionActionId: '123456',
					transactionId: 'user_1',
					click: CLICK,
					requestId: undefined,
					occurredAt: new Date(CREATED_AT),
				},
				NOW,
			);
		});

		it('passes the request it was handed to Google with', async () => {
			await run(user({ privateMetadata: { signupAdConversion: { requestId: 'req-1' } } }));

			expect(reporter.settle).toHaveBeenCalledWith(
				expect.objectContaining({ requestId: 'req-1' }),
				NOW,
			);
		});

		it('stays untouched while the reporter has nothing to change', async () => {
			await run(user());

			expect(clerkUsers.updateUserMetadata).not.toHaveBeenCalled();
			expect(logger.info).not.toHaveBeenCalled();
		});

		it('notes the request id once it was handed to Google', async () => {
			reporter.settle.mockResolvedValue({ state: 'sent', requestId: 'req-1' });

			await run(user());

			expect(clerkUsers.updateUserMetadata).toHaveBeenCalledWith('user_1', {
				privateMetadata: { signupAdConversion: { requestId: 'req-1' } },
			});
			expect(logger.info).toHaveBeenCalledWith('account.ad_conversion.sent', {
				user: { id: 'user_1' },
				requestId: 'req-1',
			});
		});

		it('drops the request id when it has to be sent again', async () => {
			reporter.settle.mockResolvedValue({ state: 'retry' });

			await run(user());

			expect(clerkUsers.updateUserMetadata).toHaveBeenCalledWith('user_1', {
				privateMetadata: { signupAdConversion: null },
			});
			expect(logger.error).not.toHaveBeenCalled();
		});

		it('is marked as reported and loses its click ID once Google counted it', async () => {
			reporter.settle.mockResolvedValue({ state: 'reported' });

			await run(user());

			expect(clerkUsers.updateUserMetadata).toHaveBeenCalledWith('user_1', {
				unsafeMetadata: { adClick: null },
				privateMetadata: { signupAdConversion: { requestId: null, status: 'reported' } },
			});
			expect(logger.info).toHaveBeenCalledWith('account.ad_conversion.reported', {
				user: { id: 'user_1' },
			});
		});

		it('is marked as failed with the reason and loses its click ID when it is given up', async () => {
			reporter.settle.mockResolvedValue({ state: 'failed', reason: 'EXPIRED_CLICK' });

			await run(user());

			expect(clerkUsers.updateUserMetadata).toHaveBeenCalledWith('user_1', {
				unsafeMetadata: { adClick: null },
				privateMetadata: {
					signupAdConversion: { requestId: null, status: 'failed', reason: 'EXPIRED_CLICK' },
				},
			});
			expect(logger.error).toHaveBeenCalledWith('account.ad_conversion.failed', {
				user: { id: 'user_1' },
				reason: 'EXPIRED_CLICK',
			});
		});
	});

	it('goes on with the next sign-up when one fails', async () => {
		reporter.settle
			.mockRejectedValueOnce(new Error('boom'))
			.mockResolvedValue({ state: 'sent', requestId: 'req-2' });

		await run(user({ id: 'user_1' }), user({ id: 'user_2' }));

		expect(logger.error).toHaveBeenCalledWith(
			'account.ad_conversion.error',
			expect.objectContaining({ user: { id: 'user_1' } }),
		);
		expect(clerkUsers.updateUserMetadata).toHaveBeenCalledTimes(1);
		expect(clerkUsers.updateUserMetadata).toHaveBeenCalledWith('user_2', {
			privateMetadata: { signupAdConversion: { requestId: 'req-2' } },
		});
	});
});
