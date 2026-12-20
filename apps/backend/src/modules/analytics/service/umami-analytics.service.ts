import { inject, singleton } from 'tsyringe';
import {
	DEFAULT_ANALYTICS_RANGE,
	TAnalyticsMetric,
	TAnalyticsRange,
	TAnalyticsResponseDto,
	TAnalyticsTopEntry,
	TTimeSeries,
} from '@shared/schemas';
import {
	type IUmamiDataPoint,
	type IUmamiPageviews,
	type IUmamiWebsiteQuery,
	type TUmamiSendOutcome,
	type TUmamiTimeUnit,
	UmamiClient,
} from '@/libs/umami';
import { ANALYTICS_START_DATE, BROWSERS, DEVICES } from '../config/constants';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Umami labels hourly buckets in Europe/Berlin time without an offset. The container runs with
 * TZ=Europe/Berlin, so `new Date(label)` reads them the way the dashboard always has.
 */
function sumSince(series: TTimeSeries[], cutoff: Date): number {
	return series
		.filter((item) => new Date(item.date) >= cutoff)
		.reduce((acc, item) => acc + item.value, 0);
}

/**
 * Start and bucket size of the time series for a range. Up to 30 days the buckets stay hourly, as
 * the chart always had them; longer ranges get coarser buckets so the response stays small.
 */
function seriesWindow(
	range: TAnalyticsRange,
	now: number,
): { startAt: number; unit: TUmamiTimeUnit } {
	switch (range) {
		case '7d':
			return { startAt: now - 7 * DAY_MS, unit: 'hour' };
		case '30d':
			return { startAt: now - 30 * DAY_MS, unit: 'hour' };
		case '90d':
			return { startAt: now - 90 * DAY_MS, unit: 'day' };
		case '12m': {
			const firstMonth = new Date(now);
			firstMonth.setMonth(firstMonth.getMonth() - 11, 1);
			firstMonth.setHours(0, 0, 0, 0);
			return { startAt: firstMonth.getTime(), unit: 'month' };
		}
		case 'all':
			return { startAt: ANALYTICS_START_DATE.getTime(), unit: 'month' };
	}
}

function findTopEntry(metrics: TAnalyticsMetric[]): TAnalyticsTopEntry | null {
	const [top] = [...metrics].sort((a, b) => b.count - a.count);
	if (!top) return null;

	const total = metrics.reduce((sum, item) => sum + item.count, 0);
	return { label: top.label, share: total > 0 ? Math.round((top.count / total) * 100) : 0 };
}

@singleton()
export class UmamiAnalyticsService {
	constructor(@inject(UmamiClient) private readonly umamiClient: UmamiClient) {}

	private mapMetrics(metrics: IUmamiDataPoint[]): TAnalyticsMetric[] {
		metrics = metrics.filter(
			(metric) => metric.x !== null && metric.x !== undefined && metric.x !== '',
		);

		return metrics.map((metric) => ({
			label: metric.x,
			count: metric.y,
		}));
	}

	private mapSessionsAndPageviews({ pageviews, sessions }: IUmamiPageviews): {
		pageviews: TTimeSeries[];
		sessions: TTimeSeries[];
	} {
		const mappedPageviews = pageviews
			.filter((metric) => metric.x !== null && metric.x !== undefined)
			.map((metric) => ({
				date: metric.x,
				value: metric.y,
			}));

		const mappedSessions = sessions
			.filter((metric) => metric.x !== null && metric.x !== undefined)
			.map((metric) => ({
				date: metric.x,
				value: metric.y,
			}));

		return {
			pageviews: mappedPageviews,
			sessions: mappedSessions,
		};
	}

	/**
	 * Forwards a scan to Umami and reports what Umami did with it (see UmamiClient.sendEvent).
	 *
	 * Only `device` is overridden here. Umami 3 honours `payload.device`/`payload.browser` via `??`,
	 * which does not fall through on '' — so an empty override silently blanks the dimension rather
	 * than letting Umami derive it. `browser` is deliberately left to Umami: it names browsers with
	 * detect-browser's lowercase keys ('chrome', 'crios', …), which is what BROWSERS maps for display
	 * and what every pre-existing row in the database uses.
	 */
	public async sendEvent(payload: {
		url: string;
		userAgent: string;
		hostname: string;
		language: string;
		referrer: string;
		deviceType: string;
		ip: string;
	}): Promise<TUmamiSendOutcome> {
		return this.umamiClient.sendEvent({
			url: payload.url,
			hostname: payload.hostname,
			language: payload.language,
			referrer: payload.referrer,
			// Sent in the body as well as in the header: browser and os are derived from it,
			// and an outbound User-Agent header is the kind of thing a proxy rewrites.
			userAgent: payload.userAgent,
			// Omitted when empty so Umami falls back to its own user-agent detection.
			device: payload.deviceType || undefined,
			ip: payload.ip,
		});
	}

	public async getViewsForEndpoint(url: string): Promise<number> {
		const now = Date.now();
		const defaultParams: IUmamiWebsiteQuery = {
			startAt: ANALYTICS_START_DATE.getTime(),
			endAt: now,
			unit: 'day',
			path: url,
			timezone: 'Europe/Berlin',
		};

		const websiteStats = await this.umamiClient.getWebsiteStats(defaultParams);

		return websiteStats?.pageviews ?? 0;
	}

	/** One breakdown from Umami, with browser and device keys turned into display names. */
	private async getMetrics(
		params: IUmamiWebsiteQuery,
		type: 'browser' | 'os' | 'device' | 'country',
	): Promise<TAnalyticsMetric[]> {
		const metrics = this.mapMetrics(await this.umamiClient.getWebsiteMetrics({ ...params, type }));
		const labels: Record<string, string> | null =
			type === 'browser' ? BROWSERS : type === 'device' ? DEVICES : null;
		if (!labels) return metrics;
		return metrics.map((metric) => ({ ...metric, label: labels[metric.label] || metric.label }));
	}

	/**
	 * Without `includeDetails` only `shortUrlStats` and `summary` leave this service: `period`, the
	 * breakdowns and the time series are Pro-only and must not reach the client at all.
	 * With a `range`, `period`, the time series and the breakdowns cover it. Without one `period`
	 * covers the default range and the breakdowns the whole lifetime as they always did, so existing
	 * API clients see no change. `shortUrlStats` and `summary` never depend on the range.
	 */
	public async getAnalyticsForEndpoint(
		url: string,
		{ includeDetails, range }: { includeDetails: boolean; range?: TAnalyticsRange },
	): Promise<TAnalyticsResponseDto> {
		const now = Date.now();
		const defaultParams: IUmamiWebsiteQuery = {
			startAt: ANALYTICS_START_DATE.getTime(),
			endAt: now,
			unit: 'day',
			path: url,
			timezone: 'Europe/Berlin',
		};

		const websiteStats = await this.umamiClient.getWebsiteStats(defaultParams);

		const thirtyDaysAgo = now - 30 * DAY_MS;
		const viewsAndSessions = this.mapSessionsAndPageviews(
			await this.umamiClient.getWebsitePageviews({
				...defaultParams,
				startAt: thirtyDaysAgo,
				unit: 'hour',
			}),
		);

		const periodRange = range ?? DEFAULT_ANALYTICS_RANGE;
		const timeSeries = !includeDetails
			? null
			: periodRange === '30d'
				? viewsAndSessions
				: this.mapSessionsAndPageviews(
						await this.umamiClient.getWebsitePageviews({
							...defaultParams,
							...seriesWindow(periodRange, now),
						}),
					);

		const periodParams = { ...defaultParams, startAt: seriesWindow(periodRange, now).startAt };
		const detailsParams = range ? periodParams : defaultParams;

		const browserMetrics = includeDetails ? await this.getMetrics(detailsParams, 'browser') : null;
		const osMetrics = includeDetails ? await this.getMetrics(detailsParams, 'os') : null;
		const deviceMetrics = await this.getMetrics(defaultParams, 'device');
		const countryMetrics = await this.getMetrics(defaultParams, 'country');

		const isLifetime = periodRange === 'all';
		const asksForPeriod = includeDetails && !isLifetime;
		const periodStats = asksForPeriod
			? await this.umamiClient.getWebsiteStats(periodParams)
			: websiteStats;
		const periodDeviceMetrics = asksForPeriod
			? await this.getMetrics(periodParams, 'device')
			: deviceMetrics;
		const periodCountryMetrics = asksForPeriod
			? await this.getMetrics(periodParams, 'country')
			: countryMetrics;

		const oneWeekAgo = new Date(now);
		oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

		return {
			shortUrlStats: websiteStats,
			summary: {
				pageviewsLast7Days: sumSince(viewsAndSessions.pageviews, oneWeekAgo),
				visitorsLast7Days: sumSince(viewsAndSessions.sessions, oneWeekAgo),
				topCountry: findTopEntry(countryMetrics),
				topDevice: findTopEntry(deviceMetrics),
			},
			period: includeDetails
				? {
						range: periodRange,
						pageviews: periodStats?.pageviews ?? 0,
						visitors: periodStats?.visitors ?? 0,
						previousPageviews: isLifetime ? null : (periodStats?.comparison?.pageviews ?? 0),
						previousVisitors: isLifetime ? null : (periodStats?.comparison?.visitors ?? 0),
						topCountry: findTopEntry(periodCountryMetrics),
						topDevice: findTopEntry(periodDeviceMetrics),
					}
				: null,
			detailsLocked: !includeDetails,
			viewsAndSessions: timeSeries,
			browserMetrics,
			osMetrics,
			deviceMetrics: includeDetails ? (range ? periodDeviceMetrics : deviceMetrics) : null,
			countryMetrics: includeDetails ? (range ? periodCountryMetrics : countryMetrics) : null,
		};
	}
}
