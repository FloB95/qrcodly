'use client';

import { useSubscriptionStatus } from '@/lib/api/billing';

export function useHasProPlan() {
	const { data, isPending } = useSubscriptionStatus();
	const subscription = data?.subscription ?? null;
	const hasProPlan =
		subscription !== null &&
		(subscription.status === 'active' || subscription.status === 'trialing');
	const isCanceled = hasProPlan && subscription?.cancelAtPeriodEnd === true;
	// Payment failed but the subscription still bills: the fix is a new card in the portal,
	// not a second checkout.
	const hasUnpaidSubscription =
		subscription?.status === 'past_due' || subscription?.status === 'unpaid';
	const hasStripeCustomer = data?.hasStripeCustomer ?? false;

	return {
		hasProPlan,
		isCanceled,
		hasUnpaidSubscription,
		isLoading: isPending,
		subscription,
		hasStripeCustomer,
	};
}
