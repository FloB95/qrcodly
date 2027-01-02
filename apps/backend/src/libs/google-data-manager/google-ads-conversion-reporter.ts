import { inject, singleton } from 'tsyringe';
import { GoogleDataManagerClient } from './google-data-manager.client';
import {
	type IGoogleAdsConversionReport,
	type IGoogleDataManagerRequestStatus,
	type TGoogleAdsConversionReportUpdate,
} from './google-data-manager.interface';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Google rejects a conversion whose click is too recent. The click is older than the conversion,
 * so a conversion of this age is safe to report.
 */
const REPORT_AFTER_MS = DAY_MS;

/** A report that is still open after this long is closed as failed, so no click ID outlives it. */
const GIVE_UP_AFTER_MS = 7 * DAY_MS;

/** Rejections that pass with time: the conversion is sent again. */
const RETRY_LATER_REASONS = new Set(['TOO_RECENT_CLICK', 'DESTINATION_TOO_RECENTLY_CREATED']);

/** Rejections that mean Google already has the conversion. */
const ALREADY_COUNTED_REASONS = new Set(['DUPLICATE_TRANSACTION_ID', 'DUPLICATE_GCLID']);

/**
 * Reports click conversions to Google Ads over several runs. Each run takes the next step for one
 * conversion: it is handed to Google once it is a day old, later runs ask Google what became of
 * it, a rejection that passes with time sends it again, and after a week it is given up. The
 * owner of a conversion keeps its state (the click and the request id) and saves what a run
 * returns.
 */
@singleton()
export class GoogleAdsConversionReporter {
	constructor(@inject(GoogleDataManagerClient) private readonly client: GoogleDataManagerClient) {}

	/** Whether conversions of this conversion action can be reported. */
	isEnabled(conversionActionId: string | undefined): conversionActionId is string {
		return !!conversionActionId && this.client.isEnabled();
	}

	/** The change the owner of the conversion has to save, or null when there is none. */
	async settle(
		report: IGoogleAdsConversionReport,
		now: Date = new Date(),
	): Promise<TGoogleAdsConversionReportUpdate | null> {
		const age = now.getTime() - report.occurredAt.getTime();
		const overdue = age > GIVE_UP_AFTER_MS;

		if (report.requestId) return this.followUp(report.requestId, overdue);
		if (overdue) return { state: 'failed', reason: 'NOT_SENT' };
		if (age < REPORT_AFTER_MS) return null;

		const { requestId: _, ...conversion } = report;
		return { state: 'sent', requestId: await this.client.sendClickConversion(conversion) };
	}

	/**
	 * Asks Google what became of the request. An overdue one is given up even when Google cannot
	 * be asked, so its click ID does not stay behind.
	 */
	private async followUp(
		requestId: string,
		overdue: boolean,
	): Promise<TGoogleAdsConversionReportUpdate | null> {
		let status: IGoogleDataManagerRequestStatus;
		try {
			status = await this.client.getRequestStatus(requestId);
		} catch (error) {
			if (!overdue) throw error;
			return { state: 'failed', reason: 'NO_ANSWER' };
		}
		const { state, errorReasons } = status;

		if (state === 'processing') {
			return overdue ? { state: 'failed', reason: 'NO_ANSWER' } : null;
		}

		const alreadyCounted =
			errorReasons.length > 0 &&
			errorReasons.every((reason) => ALREADY_COUNTED_REASONS.has(reason));
		if (state === 'success' || alreadyCounted) return { state: 'reported' };

		if (!overdue && errorReasons.some((reason) => RETRY_LATER_REASONS.has(reason))) {
			return { state: 'retry' };
		}
		return { state: 'failed', reason: errorReasons.join(',') || 'UNKNOWN' };
	}
}
