import { z } from 'zod';

/** The Google Ads click a visitor arrived with: the click ID parameter of the landing URL. */
export const GoogleAdsClickSchema = z.object({
	type: z.enum(['gclid', 'gbraid', 'wbraid']),
	id: z.string().regex(/^[A-Za-z0-9_-]{10,400}$/),
});

export type TGoogleAdsClick = z.infer<typeof GoogleAdsClickSchema>;
