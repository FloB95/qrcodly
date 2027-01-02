import { inject, injectable } from 'tsyringe';
import type Stripe from 'stripe';
import { env } from '@/core/config/env';
import { Logger } from '@/core/logging';
import { IBaseUseCase } from '@/core/interface/base-use-case.interface';
import { GoogleAdsConversionReporter } from '@/libs/google-data-manager';
import { StripeService } from '../service/stripe.service';
import {
	abandonedAdClickMetadata,
	adConversionMetadata,
	readAdClick,
	type TSessionAdClick,
} from '../service/ad-click-metadata';

const DAY_MS = 24 * 60 * 60 * 1000;

/** How far back checkout sessions are looked at; longer than the week a report may stay open. */
const LOOKBACK_MS = 14 * DAY_MS;

/** A checkout that is still unpaid after this long is abandoned and loses its click ID. */
const ABANDONED_AFTER_MS = 7 * DAY_MS;

/**
 * Reports Pro purchases that started with a Google ad to Google Ads as conversions. The ad click
 * travels in the metadata of the Stripe checkout session, which also keeps the state of the
 * report. The click ID is removed from Stripe once the report is settled or the checkout was
 * abandoned.
 */
@injectable()
export class ReportPurchaseAdConversionsUseCase implements IBaseUseCase {
	constructor(
		@inject(StripeService) private readonly stripeService: StripeService,
		@inject(GoogleAdsConversionReporter) private readonly reporter: GoogleAdsConversionReporter,
		@inject(Logger) private readonly logger: Logger,
	) {}

	async execute(now: Date = new Date()): Promise<void> {
		const conversionActionId = env.GOOGLE_ADS_PURCHASE_CONVERSION_ACTION_ID;
		if (!this.reporter.isEnabled(conversionActionId)) return;

		const since = Math.floor((now.getTime() - LOOKBACK_MS) / 1000);
		for (const session of await this.stripeService.listCheckoutSessionsSince(since)) {
			const adClick = readAdClick(session.metadata);
			if (!adClick) continue;

			try {
				await this.settle(session, adClick, conversionActionId, now);
			} catch (error) {
				this.logger.error('billing.ad_conversion.error', {
					error,
					stripe: { sessionId: session.id },
				});
			}
		}
	}

	private async settle(
		session: Stripe.Checkout.Session,
		adClick: TSessionAdClick,
		conversionActionId: string,
		now: Date,
	): Promise<void> {
		if (session.status !== 'complete' || session.payment_status !== 'paid') {
			const abandoned = now.getTime() - session.created * 1000 > ABANDONED_AFTER_MS;
			if (session.status === 'expired' || abandoned) {
				await this.stripeService.updateCheckoutSessionMetadata(
					session.id,
					abandonedAdClickMetadata(),
				);
			}
			return;
		}

		const subscription = typeof session.subscription === 'object' ? session.subscription : null;
		const update = await this.reporter.settle(
			{
				conversionActionId,
				transactionId: session.id,
				click: adClick.click,
				requestId: adClick.requestId,
				occurredAt: new Date((subscription?.created ?? session.created) * 1000),
				value: session.amount_total === null ? undefined : session.amount_total / 100,
				currency: session.currency?.toUpperCase(),
			},
			now,
		);
		if (!update) return;

		await this.stripeService.updateCheckoutSessionMetadata(
			session.id,
			adConversionMetadata(update),
		);

		const { state, ...details } = update;
		this.logger[state === 'failed' ? 'error' : 'info'](`billing.ad_conversion.${state}`, {
			stripe: { sessionId: session.id },
			...details,
		});
	}
}
