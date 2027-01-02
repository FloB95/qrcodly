import { type User } from '@clerk/fastify';
import { type TClerkUserMetadataUpdate } from '@/core/interface/clerk-user-info.interface';
import {
	GoogleAdsClickSchema,
	type TGoogleAdsClick,
	type TGoogleAdsConversionReportUpdate,
} from '@/libs/google-data-manager';

/** Key in a user's unsafe metadata: the ad click the browser hands over when the account is created. */
const CLICK_KEY = 'adClick';

/** Key in a user's private metadata: the state of the sign-up report to Google Ads. */
const REPORT_KEY = 'signupAdConversion';

type TSignupAdConversion = {
	requestId?: string;
	status?: 'reported' | 'failed';
	reason?: string;
};

export type TSignupAdClick = {
	click: TGoogleAdsClick;
	/** Set once the sign-up was handed to Google and its answer is still open */
	requestId?: string;
};

/** The ad click of a sign-up whose report to Google is not settled yet. */
export function readSignupAdClick(
	user: Pick<User, 'unsafeMetadata' | 'privateMetadata'>,
): TSignupAdClick | null {
	const click = GoogleAdsClickSchema.safeParse(user.unsafeMetadata[CLICK_KEY]);
	const report = (user.privateMetadata[REPORT_KEY] ?? {}) as TSignupAdConversion;
	if (!click.success || report.status) return null;
	return { click: click.data, requestId: report.requestId };
}

/** Metadata update for a step of the report to Google; a settled report loses its click. */
export function signupAdConversionMetadata(
	update: TGoogleAdsConversionReportUpdate,
): TClerkUserMetadataUpdate {
	switch (update.state) {
		case 'sent':
			return { privateMetadata: { [REPORT_KEY]: { requestId: update.requestId } } };
		case 'retry':
			return { privateMetadata: { [REPORT_KEY]: null } };
		case 'reported':
			return {
				unsafeMetadata: { [CLICK_KEY]: null },
				privateMetadata: { [REPORT_KEY]: { requestId: null, status: 'reported' } },
			};
		case 'failed':
			return {
				unsafeMetadata: { [CLICK_KEY]: null },
				privateMetadata: {
					[REPORT_KEY]: { requestId: null, status: 'failed', reason: update.reason },
				},
			};
	}
}
