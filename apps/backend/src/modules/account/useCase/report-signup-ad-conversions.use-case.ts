import { inject, injectable } from 'tsyringe';
import { env } from '@/core/config/env';
import { Logger } from '@/core/logging';
import { IBaseUseCase } from '@/core/interface/base-use-case.interface';
import { ClerkUserInfoService } from '@/core/services/clerk-user-info.service';
import { GoogleAdsConversionReporter } from '@/libs/google-data-manager';
import { readSignupAdClick, signupAdConversionMetadata } from '../service/signup-ad-click';

const DAY_MS = 24 * 60 * 60 * 1000;

/** How far back sign-ups are looked at; longer than the week a report may stay open. */
const LOOKBACK_MS = 14 * DAY_MS;

/**
 * Reports sign-ups that started with a Google ad to Google Ads as conversions. The browser puts
 * the ad click into the metadata of the new Clerk user, which also keeps the state of the report.
 * The click ID is removed from the user once the report is settled.
 */
@injectable()
export class ReportSignupAdConversionsUseCase implements IBaseUseCase {
	constructor(
		@inject(ClerkUserInfoService) private readonly clerkUsers: ClerkUserInfoService,
		@inject(GoogleAdsConversionReporter) private readonly reporter: GoogleAdsConversionReporter,
		@inject(Logger) private readonly logger: Logger,
	) {}

	async execute(now: Date = new Date()): Promise<void> {
		const conversionActionId = env.GOOGLE_ADS_SIGNUP_CONVERSION_ACTION_ID;
		if (!this.reporter.isEnabled(conversionActionId)) return;

		const since = new Date(now.getTime() - LOOKBACK_MS);
		for (const user of await this.clerkUsers.listUsersCreatedSince(since)) {
			const adClick = readSignupAdClick(user);
			if (!adClick) continue;

			try {
				const update = await this.reporter.settle(
					{
						conversionActionId,
						transactionId: user.id,
						click: adClick.click,
						requestId: adClick.requestId,
						occurredAt: new Date(user.createdAt),
					},
					now,
				);
				if (!update) continue;

				await this.clerkUsers.updateUserMetadata(user.id, signupAdConversionMetadata(update));

				const { state, ...details } = update;
				this.logger[state === 'failed' ? 'error' : 'info'](`account.ad_conversion.${state}`, {
					user: { id: user.id },
					...details,
				});
			} catch (error) {
				this.logger.error('account.ad_conversion.error', { error, user: { id: user.id } });
			}
		}
	}
}
