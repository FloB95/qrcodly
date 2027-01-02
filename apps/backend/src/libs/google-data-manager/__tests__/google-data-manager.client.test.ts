import 'reflect-metadata';

jest.mock('@/core/config/env', () => ({
	env: {
		...jest.requireActual('@/core/config/env').env,
		GOOGLE_ADS_CUSTOMER_ID: '1234567890',
		GOOGLE_ADS_SERVICE_ACCOUNT_KEY:
			'{"type":"service_account","client_email":"ads@test.iam","private_key":"test-private-key"}',
	},
}));

const mockGetAccessToken = jest.fn();
const mockJwt = jest.fn((_options: unknown) => ({ getAccessToken: mockGetAccessToken }));
jest.mock('google-auth-library', () => ({
	JWT: function (options: unknown) {
		return mockJwt(options);
	},
}));

import { createHash } from 'crypto';
import { env } from '@/core/config/env';
import {
	GoogleDataManagerApiError,
	GoogleDataManagerClient,
	type IGoogleAdsClickConversion,
} from '..';

const jsonResponse = (body: unknown, status = 200) =>
	({ ok: status < 400, status, json: () => Promise.resolve(body) }) as Response;

const conversion: IGoogleAdsClickConversion = {
	conversionActionId: '987654',
	click: { type: 'gclid', id: 'Cj0KCQiA_example-gclid' },
	transactionId: 'cs_test_1',
	occurredAt: new Date('2027-01-05T10:00:00.000Z'),
	value: 83.88,
	currency: 'EUR',
};

describe('GoogleDataManagerClient', () => {
	const mutableEnv = env as unknown as Record<string, unknown>;
	const serviceAccountKey = env.GOOGLE_ADS_SERVICE_ACCOUNT_KEY;
	const originalFetch = global.fetch;
	let mockFetch: jest.Mock;
	let client: GoogleDataManagerClient;

	const lastCall = () => {
		const [url, init] = mockFetch.mock.calls[mockFetch.mock.calls.length - 1] as [
			string,
			RequestInit,
		];
		return { url, init, body: init.body ? JSON.parse(init.body as string) : undefined };
	};

	beforeEach(() => {
		mutableEnv.GOOGLE_ADS_CUSTOMER_ID = '1234567890';
		mutableEnv.GOOGLE_ADS_SERVICE_ACCOUNT_KEY = serviceAccountKey;
		mutableEnv.GOOGLE_ADS_AD_USER_DATA_CONSENT = undefined;
		mockGetAccessToken.mockResolvedValue({ token: 'access-token' });
		mockFetch = jest.fn();
		global.fetch = mockFetch;
		client = new GoogleDataManagerClient();
	});

	afterEach(() => {
		global.fetch = originalFetch;
		jest.clearAllMocks();
	});

	it('is disabled and never calls Google while a variable is missing', async () => {
		mutableEnv.GOOGLE_ADS_CUSTOMER_ID = undefined;

		expect(client.isEnabled()).toBe(false);
		await expect(client.sendClickConversion(conversion)).rejects.toThrow('not configured');
		expect(mockFetch).not.toHaveBeenCalled();
	});

	it('names the variable and quotes nothing of a key that is not JSON', async () => {
		mutableEnv.GOOGLE_ADS_SERVICE_ACCOUNT_KEY = '{"private_key":"-----BEGIN PRIVATE KEY-----MIIE';

		await expect(client.sendClickConversion(conversion)).rejects.toThrow(
			/^GOOGLE_ADS_SERVICE_ACCOUNT_KEY is not valid JSON$/,
		);
		expect(mockFetch).not.toHaveBeenCalled();
	});

	describe('sendClickConversion', () => {
		it('sends the click conversion to its conversion action as the service account', async () => {
			mockFetch.mockResolvedValue(jsonResponse({ requestId: 'req-1' }));

			await expect(client.sendClickConversion(conversion)).resolves.toBe('req-1');

			expect(mockJwt).toHaveBeenCalledWith({
				email: 'ads@test.iam',
				key: 'test-private-key',
				scopes: ['https://www.googleapis.com/auth/datamanager'],
			});
			const { url, init, body } = lastCall();
			expect(url).toBe('https://datamanager.googleapis.com/v1/events:ingest');
			expect(init.method).toBe('POST');
			expect(init.headers).toEqual({
				Authorization: 'Bearer access-token',
				'Content-Type': 'application/json',
			});
			expect(body).toEqual({
				destinations: [
					{
						operatingAccount: { accountType: 'GOOGLE_ADS', accountId: '1234567890' },
						productDestinationId: '987654',
					},
				],
				events: [
					{
						adIdentifiers: { gclid: 'Cj0KCQiA_example-gclid' },
						eventTimestamp: '2027-01-05T10:00:00.000Z',
						transactionId: createHash('sha256').update('cs_test_1').digest('base64url'),
						conversionValue: 83.88,
						currency: 'EUR',
						eventSource: 'WEB',
					},
				],
			});
		});

		it('sends a transaction id of one length, the same for the same conversion', async () => {
			mockFetch.mockResolvedValue(jsonResponse({ requestId: 'req-1' }));
			const sentTransactionId = async (transactionId: string) => {
				await client.sendClickConversion({ ...conversion, transactionId });
				return lastCall().body.events[0].transactionId as string;
			};
			const sessionId = `cs_live_${'a'.repeat(58)}`;

			const first = await sentTransactionId(sessionId);

			expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
			await expect(sentTransactionId(sessionId)).resolves.toBe(first);
			await expect(sentTransactionId('user_2abc')).resolves.not.toBe(first);
		});

		it.each([
			['gbraid', { gbraid: 'app-to-web-click' }],
			['wbraid', { wbraid: 'web-to-app-click' }],
		] as const)('names a %s click by its own identifier', async (type, adIdentifiers) => {
			mockFetch.mockResolvedValue(jsonResponse({ requestId: 'req-1' }));

			await client.sendClickConversion({
				...conversion,
				click: { type, id: Object.values(adIdentifiers)[0] },
			});

			expect(lastCall().body.events[0].adIdentifiers).toEqual(adIdentifiers);
		});

		it.each([
			['granted', 'CONSENT_GRANTED'],
			['denied', 'CONSENT_DENIED'],
		])('states the configured consent "%s"', async (configured, sent) => {
			mutableEnv.GOOGLE_ADS_AD_USER_DATA_CONSENT = configured;
			mockFetch.mockResolvedValue(jsonResponse({ requestId: 'req-1' }));

			await client.sendClickConversion(conversion);

			expect(lastCall().body.consent).toEqual({ adUserData: sent });
		});

		it('rejects with the reason Google gives for an error status', async () => {
			mockFetch.mockResolvedValue(
				jsonResponse(
					{
						error: { status: 'PERMISSION_DENIED', message: 'The caller does not have permission' },
					},
					403,
				),
			);

			const error = await client.sendClickConversion(conversion).catch((e: unknown) => e);

			expect(error).toBeInstanceOf(GoogleDataManagerApiError);
			expect((error as GoogleDataManagerApiError).status).toBe(403);
			expect((error as GoogleDataManagerApiError).message).toBe(
				'Google Data Manager events.ingest returned 403: PERMISSION_DENIED The caller does not have permission',
			);
		});

		it('names the fields Google rejected', async () => {
			mockFetch.mockResolvedValue(
				jsonResponse(
					{
						error: {
							status: 'INVALID_ARGUMENT',
							message: 'There was a problem with the request.',
							details: [
								{ reason: 'INVALID_ARGUMENT' },
								{
									fieldViolations: [
										{ field: 'events.events[0].destination_references', reason: 'NOT_FOUND' },
									],
								},
							],
						},
					},
					400,
				),
			);

			await expect(client.sendClickConversion(conversion)).rejects.toThrow(
				'Google Data Manager events.ingest returned 400: INVALID_ARGUMENT There was a problem with the request. NOT_FOUND at events.events[0].destination_references',
			);
		});
	});

	describe('getRequestStatus', () => {
		const status = (requestStatus: string, reasons: string[] = []) =>
			jsonResponse({
				requestStatusPerDestination: [
					{
						requestStatus,
						errorInfo: { errorCounts: reasons.map((reason) => ({ reason, recordCount: '1' })) },
					},
				],
			});

		it('asks for the request by its id', async () => {
			mockFetch.mockResolvedValue(status('SUCCESS'));

			await client.getRequestStatus('req/1');

			const { url, init } = lastCall();
			expect(url).toBe(
				'https://datamanager.googleapis.com/v1/requestStatus:retrieve?requestId=req%2F1',
			);
			expect(init.method).toBe('GET');
			expect(init.body).toBeUndefined();
		});

		it.each([
			['SUCCESS', 'success'],
			['PROCESSING', 'processing'],
			['REQUEST_STATUS_UNKNOWN', 'processing'],
			['FAILED', 'failed'],
			['PARTIAL_SUCCESS', 'failed'],
		])('reads %s as %s', async (requestStatus, state) => {
			mockFetch.mockResolvedValue(status(requestStatus));

			await expect(client.getRequestStatus('req-1')).resolves.toEqual({ state, errorReasons: [] });
		});

		it('returns the rejection reasons without their prefix', async () => {
			mockFetch.mockResolvedValue(
				status('FAILED', [
					'PROCESSING_ERROR_REASON_TOO_RECENT_CLICK',
					'PROCESSING_ERROR_REASON_INVALID_GCLID',
				]),
			);

			await expect(client.getRequestStatus('req-1')).resolves.toEqual({
				state: 'failed',
				errorReasons: ['TOO_RECENT_CLICK', 'INVALID_GCLID'],
			});
		});

		it('treats an answer without a destination as still processing', async () => {
			mockFetch.mockResolvedValue(jsonResponse({}));

			await expect(client.getRequestStatus('req-1')).resolves.toEqual({
				state: 'processing',
				errorReasons: [],
			});
		});
	});
});
