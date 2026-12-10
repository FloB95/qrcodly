import { Get, Post } from '@/core/decorators/route';
import AbstractController from '@/core/http/controller/abstract.controller';
import { inject, injectable } from 'tsyringe';
import { type IHttpRequest } from '@/core/interface/request.interface';
import { type IHttpResponse } from '@/core/interface/response.interface';
import { NotFoundError } from '@/core/error/http';
import { StripeService } from '../../service/stripe.service';
import UserSubscriptionRepository from '../../domain/repository/user-subscription.repository';
import {
	CreateCheckoutSessionDto,
	type TCreateCheckoutSessionDto,
} from '../../domain/dto/create-checkout-session.dto';
import { CreatePortalSessionDto } from '../../domain/dto/create-portal-session.dto';
import { StartProCheckoutUseCase } from '../../useCase/start-pro-checkout.use-case';

@injectable()
export class BillingController extends AbstractController {
	constructor(
		@inject(StripeService) private readonly stripeService: StripeService,
		@inject(UserSubscriptionRepository)
		private readonly userSubscriptionRepository: UserSubscriptionRepository,
		@inject(StartProCheckoutUseCase)
		private readonly startProCheckoutUseCase: StartProCheckoutUseCase,
	) {
		super();
	}

	@Post('/checkout-session', { bodySchema: CreateCheckoutSessionDto, schema: { hide: true } })
	async createCheckoutSession(
		request: IHttpRequest<TCreateCheckoutSessionDto>,
	): Promise<IHttpResponse<{ url: string }>> {
		const result = await this.startProCheckoutUseCase.execute(request.user.id, request.body);
		return this.makeApiHttpResponse(200, result);
	}

	// Stays open during a pending account deletion: invoices, payment details and cancelling live there.
	@Post('/portal-session', {
		bodySchema: CreatePortalSessionDto,
		config: { allowedDuringAccountDeletion: true },
		schema: { hide: true },
	})
	async createPortalSession(
		request: IHttpRequest<{ locale?: string }>,
	): Promise<IHttpResponse<{ url: string }>> {
		const subscription = await this.userSubscriptionRepository.findByUserId(request.user.id);
		if (!subscription) {
			throw new NotFoundError('No subscription found');
		}

		const session = await this.stripeService.createPortalSession(
			subscription.stripeCustomerId,
			request.body.locale,
		);

		return this.makeApiHttpResponse(200, { url: session.url });
	}

	@Get('/subscription', { schema: { hide: true } })
	async getSubscription(request: IHttpRequest): Promise<
		IHttpResponse<{
			subscription: {
				status: string;
				stripePriceId: string;
				currentPeriodEnd: string;
				cancelAtPeriodEnd: boolean;
			} | null;
			hasStripeCustomer: boolean;
		}>
	> {
		const subscription = await this.userSubscriptionRepository.findByUserId(request.user.id);
		const hasStripeCustomer = !!subscription?.stripeCustomerId;

		if (!subscription || subscription.status === 'canceled') {
			return this.makeApiHttpResponse(200, { subscription: null, hasStripeCustomer });
		}

		return this.makeApiHttpResponse(200, {
			subscription: {
				status: subscription.status,
				stripePriceId: subscription.stripePriceId,
				currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
				cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
			},
			hasStripeCustomer,
		});
	}
}
