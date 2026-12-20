'use client';

import { useGetAnalyticsFromShortCodeQuery } from '@/lib/api/url-shortener';
import { useLocale, useTranslations } from 'next-intl';
import { getName } from 'i18n-iso-countries';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import {
	DEFAULT_ANALYTICS_RANGE,
	type TAnalyticsRange,
	type TAnalyticsTopEntry,
} from '@shared/schemas';
import { AnalyticsLifetimeCards, AnalyticsSummaryCards } from './AnalyticsSummaryCards';
import { AnalyticsDetails } from './AnalyticsDetails';
import { LockedAnalyticsDetails } from './LockedAnalyticsDetails';
import { AnalyticsSectionSkeleton } from './AnalyticsSectionSkeleton';
import { AnalyticsRangeSelect } from './AnalyticsRangeSelect';

/** Ranges the chart shows per month instead of per day */
export const MONTHLY_RANGES: TAnalyticsRange[] = ['12m', 'all'];

type ChartPoint = { date: string; scans: number; visitors: number };

const pad = (value: number) => String(value).padStart(2, '0');

/** Key of the day (`YYYY-MM-DD`) or month (`YYYY-MM`) a date falls in */
function bucketKey(date: Date, monthly: boolean): string {
	const month = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
	return monthly ? month : `${month}-${pad(date.getDate())}`;
}

/** The first day or month the chart shows; `null` lets the data decide */
function firstBucket(range: TAnalyticsRange, monthly: boolean): string | null {
	const start = new Date();
	switch (range) {
		case '7d':
			start.setDate(start.getDate() - 7);
			break;
		case '30d':
			start.setDate(start.getDate() - 30);
			break;
		case '90d':
			start.setDate(start.getDate() - 90);
			break;
		case '12m':
			start.setMonth(start.getMonth() - 11, 1);
			break;
		case 'all':
			return null;
	}
	return bucketKey(start, monthly);
}

/**
 * Sums the hourly, daily or monthly points of the range into one point per day or month, and fills
 * the days or months without scans with zeros, so long ranges can be compared at a glance.
 */
function toChartPoints(
	pageviews: { date: string; value: number }[],
	sessions: { date: string; value: number }[],
	range: TAnalyticsRange,
): ChartPoint[] {
	const monthly = MONTHLY_RANGES.includes(range);
	const keyLength = monthly ? 7 : 10;
	const buckets = new Map<string, { scans: number; visitors: number }>();

	for (const point of pageviews) {
		const key = point.date.slice(0, keyLength);
		const bucket = buckets.get(key) ?? { scans: 0, visitors: 0 };
		bucket.scans += point.value;
		buckets.set(key, bucket);
	}

	for (const point of sessions) {
		const key = point.date.slice(0, keyLength);
		const bucket = buckets.get(key) ?? { scans: 0, visitors: 0 };
		bucket.visitors += point.value;
		buckets.set(key, bucket);
	}

	if (buckets.size === 0) return [];

	const keys = [...buckets.keys()].sort();
	const lastKey = bucketKey(new Date(), monthly);
	const startKey = firstBucket(range, monthly) ?? keys[0]!;
	const [year, month, day] = startKey.split('-').map(Number);
	const cursor = new Date(year!, month! - 1, day ?? 1);

	const points: ChartPoint[] = [];
	for (let key = startKey; key <= lastKey; key = bucketKey(cursor, monthly)) {
		points.push({ date: key, ...(buckets.get(key) ?? { scans: 0, visitors: 0 }) });
		if (monthly) cursor.setMonth(cursor.getMonth() + 1);
		else cursor.setDate(cursor.getDate() + 1);
	}
	return points;
}

export type AnalyticsVariant = 'scan' | 'click';

export const AnalyticsSection = ({
	shortCode,
	variant = 'scan',
}: {
	shortCode: string;
	variant?: AnalyticsVariant;
}) => {
	const locale = useLocale();
	const t = useTranslations();
	const [range, setRange] = useState<TAnalyticsRange>(DEFAULT_ANALYTICS_RANGE);
	const { isLoading, isPlaceholderData, data } = useGetAnalyticsFromShortCodeQuery(
		shortCode,
		range,
	);

	const derived = useMemo(() => {
		if (!data) return null;

		const unknownLabel = t('analytics.unknownLabel');
		const withFallbackLabel = <T extends { label: string }>(item: T): T => ({
			...item,
			label: item.label.trim() === '' ? unknownLabel : item.label,
		});
		const countryName = (code: string) => getName(code.toLowerCase(), locale) ?? code;

		const withTopNames = <
			T extends { topCountry: TAnalyticsTopEntry | null; topDevice: TAnalyticsTopEntry | null },
		>(
			figures: T,
		): T => ({
			...figures,
			topCountry: figures.topCountry
				? withFallbackLabel({
						...figures.topCountry,
						label: countryName(figures.topCountry.label),
					})
				: null,
			topDevice: figures.topDevice ? withFallbackLabel(figures.topDevice) : null,
		});
		const dataRange = data.period?.range ?? DEFAULT_ANALYTICS_RANGE;

		return {
			summary: withTopNames(data.summary),
			period: data.period ? withTopNames(data.period) : null,
			details: data.detailsLocked
				? null
				: {
						dailyData: toChartPoints(
							data.viewsAndSessions?.pageviews ?? [],
							data.viewsAndSessions?.sessions ?? [],
							dataRange,
						),
						monthly: MONTHLY_RANGES.includes(dataRange),
						countryMetrics: (data.countryMetrics ?? []).map((item) =>
							withFallbackLabel({
								...item,
								code: item.label.toUpperCase(),
								label: countryName(item.label),
							}),
						),
						deviceMetrics: (data.deviceMetrics ?? []).map(withFallbackLabel),
						browserMetrics: (data.browserMetrics ?? []).map(withFallbackLabel),
						osMetrics: (data.osMetrics ?? []).map(withFallbackLabel),
					},
		};
	}, [data, locale, t]);

	if (isLoading || !data || !derived) {
		return <AnalyticsSectionSkeleton />;
	}

	return (
		<section aria-labelledby="analytics-heading">
			<div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3">
				<h2 id="analytics-heading" className="text-lg font-semibold tracking-tight">
					{t('analytics.title')}
				</h2>
				{derived.period && <AnalyticsRangeSelect value={range} onChange={setRange} />}
			</div>

			<div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
				{derived.period ? (
					<AnalyticsSummaryCards
						period={derived.period}
						totalScans={data.shortUrlStats.pageviews}
						totalVisitors={data.shortUrlStats.visitors}
						variant={variant}
					/>
				) : (
					<AnalyticsLifetimeCards
						summary={derived.summary}
						totalScans={data.shortUrlStats.pageviews}
						totalVisitors={data.shortUrlStats.visitors}
						variant={variant}
					/>
				)}

				{derived.details ? (
					<AnalyticsDetails data={derived.details} locale={locale} variant={variant} />
				) : (
					<LockedAnalyticsDetails locale={locale} variant={variant} />
				)}
			</div>
		</section>
	);
};
