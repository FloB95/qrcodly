import { z } from 'zod';

/** Periods the analytics of a short URL can cover. */
export const ANALYTICS_RANGES = ['7d', '30d', '90d', '12m', 'all'] as const;

export const AnalyticsRangeSchema = z.enum(ANALYTICS_RANGES);
export type TAnalyticsRange = z.infer<typeof AnalyticsRangeSchema>;

export const DEFAULT_ANALYTICS_RANGE: TAnalyticsRange = '30d';

export const AnalyticsQueryDto = z.object({
	range: AnalyticsRangeSchema.optional().describe(
		'Period to analyse: 7 days, 30 days, 90 days, 12 months or everything since tracking began (Pro only; ignored on other plans). When set, `period`, the time series and the breakdowns cover it; time-series points are hourly up to 30 days, daily for 90 days and monthly beyond. Without it `period` covers 30 days, the time series the last 30 days and the breakdowns the whole lifetime. `shortUrlStats` and `summary` never depend on it.',
	),
});
export type TAnalyticsQueryDto = z.infer<typeof AnalyticsQueryDto>;
