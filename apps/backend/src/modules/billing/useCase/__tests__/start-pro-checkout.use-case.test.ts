import 'reflect-metadata';
import { mock, type MockProxy } from 'jest-mock-extended';
import type Stripe from 'stripe';
import { type User } from '@clerk/fastify';
import { env } from '@/core/config/env';
import { type Logger } from '@/core/logging';
import { type ClerkClient } from '@/libs/clerk';
import { type GoogleAdsConversionReporter } from '@/libs/google-data-manager';
import type UserSubscriptionRepository from '../../domain/repository/user-subscription.repository';
import { type StripeService } from '../../service/stripe.service';
import { StartProCheckoutUseCase } from '../start-pro-checkout.use-case';

const USER_ID = 'user_buying';

describe('StartProCheckoutUseCase', () => {
	let stripe: MockProxy<StripeService>;
	let clerkClient: MockProxy<ClerkClient>;
	let useCase: StartProCheckoutUseCase;

	beforeEach(() => {
		stripe = mock<StripeService>();
		stripe.findOrCreateCustomer.mockResolvedValue({ id: 'cus_1' } as Stripe.Customer);
		stripe.createCheckoutSession.mockResolvedValue({
			url: 'https://checkout.test/session',
		} as Stripe.Checkout.Session);
		clerkClient = mock<ClerkClient>();
		const subscriptions = mock<UserSubscriptionRepository>();
		subscriptions.findByUserId.mockResolvedValue(undefined);

		useCase = new StartProCheckoutUseCase(
			stripe,
			subscriptions,
			mock<Logger>(),
			mock<GoogleAdsConversionReporter>(),
			clerkClient,
		);
	});

	it('registers the Stripe customer under the primary address, not an older one', async () => {
		clerkClient.getUser.mockResolvedValue({
			primaryEmailAddress: { emailAddress: 'current@example.com' },
			emailAddresses: [
				{ emailAddress: 'replaced@example.com' },
				{ emailAddress: 'current@example.com' },
			],
			firstName: 'Jane',
			lastName: 'Doe',
		} as unknown as User);

		await expect(
			useCase.execute(USER_ID, { priceId: env.STRIPE_PRO_PRICE_ID_MONTHLY }),
		).resolves.toEqual({ url: 'https://checkout.test/session' });

		expect(stripe.findOrCreateCustomer).toHaveBeenCalledWith(
			USER_ID,
			'current@example.com',
			'Jane Doe',
		);
	});
});
