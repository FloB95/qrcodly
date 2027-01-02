import 'reflect-metadata';

jest.mock('@/core/config/env', () => ({
	env: {
		...jest.requireActual('@/core/config/env').env,
		GOOGLE_ADS_PURCHASE_CONVERSION_ACTION_ID: '987654',
	},
}));

import { mock, type MockProxy } from 'jest-mock-extended';
import type Stripe from 'stripe';
import { type Logger } from '@/core/logging';
import { type GoogleAdsConversionReporter } from '@/libs/google-data-manager';
import { type StripeService } from '../../service/stripe.service';
import { ReportPurchaseAdConversionsUseCase } from '../report-purchase-ad-conversions.use-case';

const NOW = new Date('2027-01-10T12:00:00.000Z');
const HOUR_S = 60 * 60;
const DAY_S = 24 * HOUR_S;
const NOW_S = NOW.getTime() / 1000;

const CLICK = { adClickType: 'gclid', adClickId: 'Cj0KCQiA_example-gclid' };
const CLEARED = { adClickType: '', adClickId: '', adConversionRequestId: '' };

const session = (overrides: Partial<Stripe.Checkout.Session> = {}) =>
	({
		id: 'cs_1',
		status: 'complete',
		payment_status: 'paid',
		created: NOW_S - 2 * DAY_S,
		amount_total: 8388,
		currency: 'eur',
		subscription: { created: NOW_S - 2 * DAY_S + 300 },
		metadata: { clerkUserId: 'user_1', ...CLICK },
		...overrides,
	}) as Stripe.Checkout.Session;

describe('ReportPurchaseAdConversionsUseCase', () => {
	let stripe: MockProxy<StripeService>;
	let reporter: MockProxy<GoogleAdsConversionReporter>;
	let logger: MockProxy<Logger>;
	let useCase: ReportPurchaseAdConversionsUseCase;

	const run = async (...sessions: Stripe.Checkout.Session[]) => {
		stripe.listCheckoutSessionsSince.mockResolvedValue(sessions);
		await useCase.execute(NOW);
	};

	beforeEach(() => {
		stripe = mock<StripeService>();
		reporter = mock<GoogleAdsConversionReporter>();
		logger = mock<Logger>();
		reporter.isEnabled.mockReturnValue(true);
		reporter.settle.mockResolvedValue(null);
		useCase = new ReportPurchaseAdConversionsUseCase(stripe, reporter, logger);
	});

	it('does nothing while reporting is not configured', async () => {
		reporter.isEnabled.mockReturnValue(false);

		await run(session());

		expect(reporter.isEnabled).toHaveBeenCalledWith('987654');
		expect(stripe.listCheckoutSessionsSince).not.toHaveBeenCalled();
		expect(reporter.settle).not.toHaveBeenCalled();
	});

	it('looks at the checkout sessions of the last 14 days', async () => {
		await run();

		expect(stripe.listCheckoutSessionsSince).toHaveBeenCalledWith(NOW_S - 14 * DAY_S);
	});

	it.each([
		['without an ad click', { clerkUserId: 'user_1' }],
		['with a malformed ad click', { adClickType: 'gclid', adClickId: '<script>' }],
	])('ignores a purchase %s', async (_, metadata) => {
		await run(session({ metadata }));

		expect(reporter.settle).not.toHaveBeenCalled();
		expect(stripe.updateCheckoutSessionMetadata).not.toHaveBeenCalled();
	});

	describe('a paid checkout with an ad click', () => {
		it('is passed to the reporter with the paid amount and the time of the purchase', async () => {
			await run(session());

			expect(reporter.settle).toHaveBeenCalledWith(
				{
					conversionActionId: '987654',
					transactionId: 'cs_1',
					click: { type: 'gclid', id: 'Cj0KCQiA_example-gclid' },
					requestId: undefined,
					occurredAt: new Date((NOW_S - 2 * DAY_S + 300) * 1000),
					value: 83.88,
					currency: 'EUR',
				},
				NOW,
			);
		});

		it('passes the request it was handed to Google with', async () => {
			await run(session({ metadata: { ...CLICK, adConversionRequestId: 'req-1' } }));

			expect(reporter.settle).toHaveBeenCalledWith(
				expect.objectContaining({ requestId: 'req-1' }),
				NOW,
			);
		});

		it('stays untouched while the reporter has nothing to change', async () => {
			await run(session());

			expect(stripe.updateCheckoutSessionMetadata).not.toHaveBeenCalled();
			expect(logger.info).not.toHaveBeenCalled();
		});

		it('notes the request id once it was handed to Google', async () => {
			reporter.settle.mockResolvedValue({ state: 'sent', requestId: 'req-1' });

			await run(session());

			expect(stripe.updateCheckoutSessionMetadata).toHaveBeenCalledWith('cs_1', {
				adConversionRequestId: 'req-1',
			});
			expect(logger.info).toHaveBeenCalledWith('billing.ad_conversion.sent', {
				stripe: { sessionId: 'cs_1' },
				requestId: 'req-1',
			});
		});

		it('drops the request id when it has to be sent again', async () => {
			reporter.settle.mockResolvedValue({ state: 'retry' });

			await run(session());

			expect(stripe.updateCheckoutSessionMetadata).toHaveBeenCalledWith('cs_1', {
				adConversionRequestId: '',
			});
			expect(logger.error).not.toHaveBeenCalled();
		});

		it('is marked as reported and loses its click ID once Google counted it', async () => {
			reporter.settle.mockResolvedValue({ state: 'reported' });

			await run(session());

			expect(stripe.updateCheckoutSessionMetadata).toHaveBeenCalledWith('cs_1', {
				...CLEARED,
				adConversionStatus: 'reported',
			});
			expect(logger.info).toHaveBeenCalledWith('billing.ad_conversion.reported', {
				stripe: { sessionId: 'cs_1' },
			});
		});

		it('is marked as failed with the reason and loses its click ID when it is given up', async () => {
			reporter.settle.mockResolvedValue({ state: 'failed', reason: 'EXPIRED_CLICK' });

			await run(session());

			expect(stripe.updateCheckoutSessionMetadata).toHaveBeenCalledWith('cs_1', {
				...CLEARED,
				adConversionStatus: 'failed',
				adConversionError: 'EXPIRED_CLICK',
			});
			expect(logger.error).toHaveBeenCalledWith('billing.ad_conversion.failed', {
				stripe: { sessionId: 'cs_1' },
				reason: 'EXPIRED_CLICK',
			});
		});

		it('is tried again on the next run when Google cannot be reached', async () => {
			reporter.settle.mockRejectedValue(new Error('timeout'));

			await run(session());

			expect(stripe.updateCheckoutSessionMetadata).not.toHaveBeenCalled();
			expect(logger.error).toHaveBeenCalledWith(
				'billing.ad_conversion.error',
				expect.objectContaining({ stripe: { sessionId: 'cs_1' } }),
			);
		});
	});

	describe('a checkout that was not paid', () => {
		it('loses its click ID once it expired', async () => {
			await run(session({ status: 'expired', payment_status: 'unpaid' }));

			expect(reporter.settle).not.toHaveBeenCalled();
			expect(stripe.updateCheckoutSessionMetadata).toHaveBeenCalledWith('cs_1', CLEARED);
		});

		it('keeps its click ID while it is still open', async () => {
			await run(session({ status: 'open', payment_status: 'unpaid', created: NOW_S - HOUR_S }));

			expect(stripe.updateCheckoutSessionMetadata).not.toHaveBeenCalled();
		});

		it('loses its click ID when the payment has not arrived after a week', async () => {
			await run(session({ payment_status: 'unpaid', created: NOW_S - 7 * DAY_S - 60 }));

			expect(reporter.settle).not.toHaveBeenCalled();
			expect(stripe.updateCheckoutSessionMetadata).toHaveBeenCalledWith('cs_1', CLEARED);
		});
	});

	it('goes on with the next purchase when one fails', async () => {
		reporter.settle
			.mockRejectedValueOnce(new Error('boom'))
			.mockResolvedValue({ state: 'sent', requestId: 'req-2' });

		await run(session({ id: 'cs_1' }), session({ id: 'cs_2' }));

		expect(stripe.updateCheckoutSessionMetadata).toHaveBeenCalledTimes(1);
		expect(stripe.updateCheckoutSessionMetadata).toHaveBeenCalledWith('cs_2', {
			adConversionRequestId: 'req-2',
		});
	});
});
