import 'reflect-metadata';
import { mock, type MockProxy } from 'jest-mock-extended';
import {
	GoogleAdsConversionReporter,
	type GoogleDataManagerClient,
	type IGoogleAdsConversionReport,
} from '..';

const NOW = new Date('2027-01-10T12:00:00.000Z');
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const ago = (ms: number) => new Date(NOW.getTime() - ms);

const report = (
	overrides: Partial<IGoogleAdsConversionReport> = {},
): IGoogleAdsConversionReport => ({
	conversionActionId: '987654',
	transactionId: 'cs_1',
	click: { type: 'gclid', id: 'Cj0KCQiA_example-gclid' },
	occurredAt: ago(2 * DAY_MS),
	value: 83.88,
	currency: 'EUR',
	...overrides,
});

describe('GoogleAdsConversionReporter', () => {
	let client: MockProxy<GoogleDataManagerClient>;
	let reporter: GoogleAdsConversionReporter;

	beforeEach(() => {
		client = mock<GoogleDataManagerClient>();
		client.isEnabled.mockReturnValue(true);
		client.sendClickConversion.mockResolvedValue('req-1');
		reporter = new GoogleAdsConversionReporter(client);
	});

	describe('isEnabled', () => {
		it('needs the conversion action and the access to Google', () => {
			expect(reporter.isEnabled('987654')).toBe(true);
			expect(reporter.isEnabled(undefined)).toBe(false);

			client.isEnabled.mockReturnValue(false);
			expect(reporter.isEnabled('987654')).toBe(false);
		});
	});

	describe('a conversion that was not sent yet', () => {
		it('waits until it is a day old', async () => {
			await expect(
				reporter.settle(report({ occurredAt: ago(DAY_MS - HOUR_MS) }), NOW),
			).resolves.toBeNull();

			expect(client.sendClickConversion).not.toHaveBeenCalled();
		});

		it('is handed to Google and returns the request id to keep', async () => {
			await expect(reporter.settle(report(), NOW)).resolves.toEqual({
				state: 'sent',
				requestId: 'req-1',
			});

			expect(client.sendClickConversion).toHaveBeenCalledWith({
				conversionActionId: '987654',
				transactionId: 'cs_1',
				click: { type: 'gclid', id: 'Cj0KCQiA_example-gclid' },
				occurredAt: ago(2 * DAY_MS),
				value: 83.88,
				currency: 'EUR',
			});
		});

		it('rejects when Google cannot be reached, so the next run tries again', async () => {
			client.sendClickConversion.mockRejectedValue(new Error('timeout'));

			await expect(reporter.settle(report(), NOW)).rejects.toThrow('timeout');
		});

		it('is given up when it could not be sent for a week', async () => {
			await expect(
				reporter.settle(report({ occurredAt: ago(7 * DAY_MS + HOUR_MS) }), NOW),
			).resolves.toEqual({ state: 'failed', reason: 'NOT_SENT' });

			expect(client.sendClickConversion).not.toHaveBeenCalled();
		});
	});

	describe('a conversion that was handed to Google', () => {
		const sent = (overrides: Partial<IGoogleAdsConversionReport> = {}) =>
			report({ requestId: 'req-1', ...overrides });

		it('is reported once Google counted it', async () => {
			client.getRequestStatus.mockResolvedValue({ state: 'success', errorReasons: [] });

			await expect(reporter.settle(sent(), NOW)).resolves.toEqual({ state: 'reported' });

			expect(client.getRequestStatus).toHaveBeenCalledWith('req-1');
			expect(client.sendClickConversion).not.toHaveBeenCalled();
		});

		it('stays untouched while Google is still processing it', async () => {
			client.getRequestStatus.mockResolvedValue({ state: 'processing', errorReasons: [] });

			await expect(reporter.settle(sent(), NOW)).resolves.toBeNull();
		});

		it.each(['DUPLICATE_TRANSACTION_ID', 'DUPLICATE_GCLID'])(
			'counts as reported when Google already had it (%s)',
			async (reason) => {
				client.getRequestStatus.mockResolvedValue({ state: 'failed', errorReasons: [reason] });

				await expect(reporter.settle(sent(), NOW)).resolves.toEqual({ state: 'reported' });
			},
		);

		it.each(['TOO_RECENT_CLICK', 'DESTINATION_TOO_RECENTLY_CREATED'])(
			'is sent again after the rejection %s',
			async (reason) => {
				client.getRequestStatus.mockResolvedValue({ state: 'failed', errorReasons: [reason] });

				await expect(reporter.settle(sent(), NOW)).resolves.toEqual({ state: 'retry' });
			},
		);

		it('is given up with the reasons of any other rejection', async () => {
			client.getRequestStatus.mockResolvedValue({
				state: 'failed',
				errorReasons: ['EXPIRED_CLICK', 'INVALID_GCLID'],
			});

			await expect(reporter.settle(sent(), NOW)).resolves.toEqual({
				state: 'failed',
				reason: 'EXPIRED_CLICK,INVALID_GCLID',
			});
		});

		it('is given up as UNKNOWN when Google names no reason', async () => {
			client.getRequestStatus.mockResolvedValue({ state: 'failed', errorReasons: [] });

			await expect(reporter.settle(sent(), NOW)).resolves.toEqual({
				state: 'failed',
				reason: 'UNKNOWN',
			});
		});

		it.each([
			['Google never answered', { state: 'processing', errorReasons: [] }, 'NO_ANSWER'],
			[
				'the click stayed too recent',
				{ state: 'failed', errorReasons: ['TOO_RECENT_CLICK'] },
				'TOO_RECENT_CLICK',
			],
		] as const)('is given up after a week when %s', async (_, status, reason) => {
			client.getRequestStatus.mockResolvedValue({
				...status,
				errorReasons: [...status.errorReasons],
			});

			await expect(
				reporter.settle(sent({ occurredAt: ago(7 * DAY_MS + HOUR_MS) }), NOW),
			).resolves.toEqual({ state: 'failed', reason });
		});

		it('rejects when Google cannot be asked, so the next run asks again', async () => {
			client.getRequestStatus.mockRejectedValue(new Error('unreachable'));

			await expect(reporter.settle(sent(), NOW)).rejects.toThrow('unreachable');
		});

		it('is given up after a week when Google still cannot be asked', async () => {
			client.getRequestStatus.mockRejectedValue(new Error('unreachable'));

			await expect(
				reporter.settle(sent({ occurredAt: ago(7 * DAY_MS + HOUR_MS) }), NOW),
			).resolves.toEqual({ state: 'failed', reason: 'NO_ANSWER' });
		});
	});
});
