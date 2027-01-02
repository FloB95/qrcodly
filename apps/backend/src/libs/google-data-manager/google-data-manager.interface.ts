import { type TGoogleAdsClick } from './google-ads-click';

export interface IGoogleAdsClickConversion {
	/** ID of a conversion action of the type "import from clicks" */
	conversionActionId: string;
	click: TGoogleAdsClick;
	/**
	 * Own id of the conversion. Google gets a hash of it and counts one conversion per transaction id
	 * and conversion action, so sending it again is harmless
	 */
	transactionId: string;
	occurredAt: Date;
	value?: number;
	/** ISO 4217 code of the value */
	currency?: string;
}

/** A click conversion on its way to Google, as its owner keeps it between the runs of the reporter */
export interface IGoogleAdsConversionReport extends IGoogleAdsClickConversion {
	/** Request the conversion was handed to Google with, while Google's answer is open */
	requestId?: string;
}

/**
 * What a run of the reporter changed: handed to Google (`sent`), to be sent again on the next
 * run (`retry`), counted by Google (`reported`) or given up (`failed`).
 */
export type TGoogleAdsConversionReportUpdate =
	| { state: 'sent'; requestId: string }
	| { state: 'retry' }
	| { state: 'reported' }
	| { state: 'failed'; reason: string };

export type TGoogleDataManagerRequestState = 'processing' | 'success' | 'failed';

export interface IGoogleDataManagerRequestStatus {
	state: TGoogleDataManagerRequestState;
	/** Why events were rejected, without the PROCESSING_ERROR_REASON_ prefix (e.g. TOO_RECENT_CLICK) */
	errorReasons: string[];
}

/** Answer of events:ingest */
export interface IGoogleDataManagerIngestResponse {
	requestId: string;
}

/** Answer of requestStatus:retrieve, reduced to the fields that are read */
export interface IGoogleDataManagerStatusResponse {
	requestStatusPerDestination?: {
		requestStatus?: string;
		errorInfo?: { errorCounts?: { reason?: string }[] };
	}[];
}

/** Body Google sends along with an error status; the field violations name what was rejected */
export interface IGoogleDataManagerErrorResponse {
	error?: {
		status?: string;
		message?: string;
		details?: { fieldViolations?: { field?: string; reason?: string }[] }[];
	};
}

export interface IGoogleDataManagerRequest {
	/** Fixed name for the metrics */
	operation: string;
	method: 'GET' | 'POST';
	path: string;
	body?: unknown;
}
