import { createHash } from 'crypto';
import { singleton } from 'tsyringe';
import { JWT } from 'google-auth-library';
import { env } from '@/core/config/env';
import { trackExternal } from '@/core/metrics';
import { GoogleDataManagerApiError } from './google-data-manager.error';
import {
	type IGoogleAdsClickConversion,
	type IGoogleDataManagerErrorResponse,
	type IGoogleDataManagerIngestResponse,
	type IGoogleDataManagerRequest,
	type IGoogleDataManagerRequestStatus,
	type IGoogleDataManagerStatusResponse,
} from './google-data-manager.interface';

const BASE_URL = 'https://datamanager.googleapis.com/v1';
const SCOPE = 'https://www.googleapis.com/auth/datamanager';
const TIMEOUT_MS = 10000;
const ERROR_REASON_PREFIX = 'PROCESSING_ERROR_REASON_';

const CONSENT_STATUS = { granted: 'CONSENT_GRANTED', denied: 'CONSENT_DENIED' } as const;

/**
 * HTTP client for the Google Data Manager API, limited to click conversions of one Google Ads
 * account. API behaviour it relies on (developers.google.com/data-manager/api):
 * - A service account authenticates with the datamanager scope and no developer token. It needs
 *   the Data Manager API enabled in its Cloud project and Standard access to the Google Ads account.
 * - events:ingest only checks the request and answers with a request id. Whether an event was
 *   counted is known later, from requestStatus:retrieve (Google suggests waiting 30 minutes).
 * - `productDestinationId` is the id of a conversion action of the type "import from clicks".
 * - Without a login account the operating account is used, which fits a service account that was
 *   added to the Google Ads account itself.
 * - One conversion is counted per transaction id and conversion action. Google gets a hash of the
 *   caller's id: it has one length whatever the id, and no id of ours leaves the system.
 */
@singleton()
export class GoogleDataManagerClient {
	private auth?: JWT;

	isEnabled(): boolean {
		return !!env.GOOGLE_ADS_CUSTOMER_ID && !!env.GOOGLE_ADS_SERVICE_ACCOUNT_KEY;
	}

	/**
	 * Hands the conversion to Google and returns the request id. Google has only accepted the
	 * request by then; getRequestStatus tells whether the conversion was counted.
	 */
	async sendClickConversion(conversion: IGoogleAdsClickConversion): Promise<string> {
		const consent = env.GOOGLE_ADS_AD_USER_DATA_CONSENT;
		const { requestId } = await this.request<IGoogleDataManagerIngestResponse>({
			operation: 'events.ingest',
			method: 'POST',
			path: '/events:ingest',
			body: {
				destinations: [
					{
						operatingAccount: { accountType: 'GOOGLE_ADS', accountId: env.GOOGLE_ADS_CUSTOMER_ID },
						productDestinationId: conversion.conversionActionId,
					},
				],
				consent: consent ? { adUserData: CONSENT_STATUS[consent] } : undefined,
				events: [
					{
						adIdentifiers: { [conversion.click.type]: conversion.click.id },
						eventTimestamp: conversion.occurredAt.toISOString(),
						transactionId: createHash('sha256')
							.update(conversion.transactionId)
							.digest('base64url'),
						conversionValue: conversion.value,
						currency: conversion.currency,
						eventSource: 'WEB',
					},
				],
			},
		});
		return requestId;
	}

	/** What became of the single event of an earlier sendClickConversion */
	async getRequestStatus(requestId: string): Promise<IGoogleDataManagerRequestStatus> {
		const response = await this.request<IGoogleDataManagerStatusResponse>({
			operation: 'requestStatus.retrieve',
			method: 'GET',
			path: `/requestStatus:retrieve?requestId=${encodeURIComponent(requestId)}`,
		});

		const destination = response.requestStatusPerDestination?.[0];
		const errorReasons = (destination?.errorInfo?.errorCounts ?? []).flatMap(({ reason }) =>
			reason ? [reason.replace(ERROR_REASON_PREFIX, '')] : [],
		);

		switch (destination?.requestStatus) {
			case 'SUCCESS':
				return { state: 'success', errorReasons };
			case 'FAILED':
			case 'PARTIAL_SUCCESS':
				return { state: 'failed', errorReasons };
			default:
				return { state: 'processing', errorReasons };
		}
	}

	/**
	 * The service account of the configured key. The error for a key that is not JSON names only the
	 * variable, never a part of the key.
	 */
	private getAuth(): JWT {
		if (this.auth) return this.auth;

		let key: Record<string, string>;
		try {
			key = JSON.parse(env.GOOGLE_ADS_SERVICE_ACCOUNT_KEY!) as Record<string, string>;
		} catch {
			throw new Error('GOOGLE_ADS_SERVICE_ACCOUNT_KEY is not valid JSON');
		}
		this.auth = new JWT({ email: key.client_email, key: key.private_key, scopes: [SCOPE] });
		return this.auth;
	}

	private async request<T>({
		operation,
		method,
		path,
		body,
	}: IGoogleDataManagerRequest): Promise<T> {
		if (!this.isEnabled()) throw new Error('Google Ads conversion reporting is not configured');

		const auth = this.getAuth();

		return trackExternal('google_data_manager', operation, async () => {
			const { token } = await auth.getAccessToken();
			const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
			if (body !== undefined) headers['Content-Type'] = 'application/json';

			const response = await fetch(`${BASE_URL}${path}`, {
				method,
				headers,
				body: body === undefined ? undefined : JSON.stringify(body),
				signal: AbortSignal.timeout(TIMEOUT_MS),
			});
			if (!response.ok) {
				const { error } = (await response
					.json()
					.catch(() => ({}))) as IGoogleDataManagerErrorResponse;
				const violations = (error?.details ?? []).flatMap((detail) =>
					(detail.fieldViolations ?? []).map(({ field, reason }) => `${reason} at ${field}`),
				);
				throw new GoogleDataManagerApiError(
					response.status,
					operation,
					[error?.status, error?.message, ...violations].filter(Boolean).join(' ') || undefined,
				);
			}
			return (await response.json()) as T;
		});
	}
}
