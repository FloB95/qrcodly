import { z } from 'zod';
import { GoogleAdsClickSchema } from '@/libs/google-data-manager';

export const CreateCheckoutSessionDto = z.object({
	priceId: z.string(),
	locale: z.string().optional(),
	successUrl: z.url().optional(),
	cancelUrl: z.url().optional(),
	adClick: GoogleAdsClickSchema.optional().catch(undefined),
});

export type TCreateCheckoutSessionDto = z.infer<typeof CreateCheckoutSessionDto>;
