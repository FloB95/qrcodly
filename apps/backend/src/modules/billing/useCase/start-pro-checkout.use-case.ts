import { inject, injectable } from 'tsyringe';
import { createClerkClient } from '@clerk/fastify';
import { env } from '@/core/config/env';
import { Logger } from '@/core/logging';
import { BadRequestError, ConflictError } from '@/core/error/http';
import { IBaseUseCase } from '@/core/interface/base-use-case.interface';
import { GoogleAdsConversionReporter } from '@/libs/google-data-manager';
import UserSubscriptionRepository from '../domain/repository/user-subscription.repository';
import { type TCreateCheckoutSessionDto } from '../domain/dto/create-checkout-session.dto';
import { StripeService } from '../service/stripe.service';
import { adClickMetadata } from '../service/ad-click-metadata';
import { PRO_PRICE_IDS } from '../config/stripe-prices';
import { isAllowedRedirect } from '../http/redirect-guard';

/** A subscription in one of these states still bills, so buying Pro again would charge twice. */
const BILLING_STATUSES = new Set(['active', 'trialing', 'past_due', 'unpaid', 'paused']);

/** Opens a Stripe checkout for Pro, unless the user already pays for a Pro subscription. */
@injectable()
export class StartProCheckoutUseCase implements IBaseUseCase {
	private clerkClient: ReturnType<typeof createClerkClient>;

	constructor(
		@inject(StripeService) private readonly stripeService: StripeService,
		@inject(UserSubscriptionRepository)
		private readonly userSubscriptionRepository: UserSubscriptionRepository,
		@inject(Logger) private readonly logger: Logger,
		@inject(GoogleAdsConversionReporter)
		private readonly adConversionReporter: GoogleAdsConversionReporter,
	) {
		this.clerkClient = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });
	}

	async execute(userId: string, dto: TCreateCheckoutSessionDto): Promise<{ url: string }> {
		const { priceId, locale, successUrl, cancelUrl, adClick } = dto;

		if (!priceId || !PRO_PRICE_IDS.has(priceId)) {
			throw new BadRequestError('Invalid price ID');
		}

		if (!isAllowedRedirect(successUrl) || !isAllowedRedirect(cancelUrl)) {
			throw new BadRequestError('Invalid redirect URL');
		}

		const existing = await this.userSubscriptionRepository.findByUserId(userId);
		if (existing && BILLING_STATUSES.has(existing.status)) {
			throw new ConflictError(
				'You already have a Pro subscription. Manage it in the billing portal instead of buying again.',
			);
		}

		try {
			const user = await this.clerkClient.users.getUser(userId);
			const email = user.emailAddresses[0]?.emailAddress ?? '';
			const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || undefined;

			const customer = await this.stripeService.findOrCreateCustomer(userId, email, name);
			await this.stripeService.expireOpenProCheckoutSessions(customer.id);

			const session = await this.stripeService.createCheckoutSession({
				customerId: customer.id,
				priceId,
				successUrl: successUrl || `${env.FRONTEND_URL}/dashboard/settings/billing?checkout=success`,
				cancelUrl: cancelUrl || `${env.FRONTEND_URL}/plans`,
				userId,
				locale,
				sessionMetadata:
					adClick &&
					this.adConversionReporter.isEnabled(env.GOOGLE_ADS_PURCHASE_CONVERSION_ACTION_ID)
						? adClickMetadata(adClick)
						: undefined,
			});

			return { url: session.url! };
		} catch (e) {
			const err = e instanceof Error ? e : new Error(String(e));
			this.logger.error('billing.checkout.error', {
				error: { message: err.message, stack: err.stack, name: err.name },
			});
			throw e;
		}
	}
}
