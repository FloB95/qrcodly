import type Stripe from 'stripe';
import {
	GoogleAdsClickSchema,
	type TGoogleAdsClick,
	type TGoogleAdsConversionReportUpdate,
} from '@/libs/google-data-manager';

/**
 * Metadata keys of a Stripe checkout session that carry an ad click until the purchase is
 * reported to Google Ads. The click keys are removed once the report is settled.
 */
const KEYS = {
	type: 'adClickType',
	id: 'adClickId',
	requestId: 'adConversionRequestId',
	status: 'adConversionStatus',
	error: 'adConversionError',
} as const;

/** Update that removes the click and the open request; Stripe drops a key with an empty value. */
const CLEARED = { [KEYS.type]: '', [KEYS.id]: '', [KEYS.requestId]: '' };

/** Stripe keeps at most 500 characters per metadata value. */
const MAX_VALUE_LENGTH = 500;

export type TSessionAdClick = {
	click: TGoogleAdsClick;
	/** Set once the purchase was handed to Google and its answer is still open */
	requestId?: string;
};

/** Metadata that puts the ad click on a new checkout session. */
export function adClickMetadata(click: TGoogleAdsClick): Record<string, string> {
	return { [KEYS.type]: click.type, [KEYS.id]: click.id };
}

/** The ad click a checkout session still carries. */
export function readAdClick(metadata: Stripe.Metadata | null): TSessionAdClick | null {
	const click = GoogleAdsClickSchema.safeParse({
		type: metadata?.[KEYS.type],
		id: metadata?.[KEYS.id],
	});
	if (!click.success) return null;
	return { click: click.data, requestId: metadata?.[KEYS.requestId] || undefined };
}

/** Metadata update that removes the ad click of a checkout that was never paid. */
export function abandonedAdClickMetadata(): Record<string, string> {
	return CLEARED;
}

/** Metadata update for a step of the report to Google; a settled report loses its click. */
export function adConversionMetadata(
	update: TGoogleAdsConversionReportUpdate,
): Record<string, string> {
	switch (update.state) {
		case 'sent':
			return { [KEYS.requestId]: update.requestId };
		case 'retry':
			return { [KEYS.requestId]: '' };
		case 'reported':
			return { ...CLEARED, [KEYS.status]: 'reported' };
		case 'failed':
			return {
				...CLEARED,
				[KEYS.status]: 'failed',
				[KEYS.error]: update.reason.slice(0, MAX_VALUE_LENGTH),
			};
	}
}
