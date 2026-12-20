'use client';

import type { ComponentType, SVGProps } from 'react';
import { Card } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
	ArrowTrendingDownIcon,
	ArrowTrendingUpIcon,
	EyeIcon,
	UserGroupIcon,
	MapPinIcon,
	DevicePhoneMobileIcon,
} from '@heroicons/react/24/outline';
import { useLocale, useTranslations } from 'next-intl';
import type { TAnalyticsPeriod, TAnalyticsSummary, TAnalyticsTopEntry } from '@shared/schemas';
import { cn } from '@/lib/utils';
import { AnimatedCounter } from './AnimatedCounter';
import type { AnalyticsVariant } from './AnalyticsSection';

interface AnalyticsSummaryCardsProps {
	/** Figures of the chosen period, with country and device already turned into display names */
	period: TAnalyticsPeriod;
	totalScans: number;
	totalVisitors: number;
	variant?: AnalyticsVariant;
}

interface AnalyticsLifetimeCardsProps {
	/** Lifetime figures, with country and device already turned into display names */
	summary: TAnalyticsSummary;
	totalScans: number;
	totalVisitors: number;
	variant?: AnalyticsVariant;
}

function AutoFitText({ text }: { text: string }) {
	const len = text.length;
	const sizeClass = len > 14 ? 'text-base' : len > 10 ? 'text-lg' : 'text-2xl';

	return (
		<span className={`${sizeClass} font-bold leading-tight line-clamp-2 break-words`}>{text}</span>
	);
}

function SummaryCard({
	label,
	icon: Icon,
	children,
	subText,
}: {
	label: string;
	icon: ComponentType<SVGProps<SVGSVGElement>>;
	children: React.ReactNode;
	subText: React.ReactNode;
}) {
	return (
		<Card className="relative overflow-hidden p-5 flex flex-col">
			<Icon className="absolute right-3 top-3 size-10 lg:size-12 text-muted-foreground/25 stroke-1 pointer-events-none" />
			<span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
				{label}
			</span>
			<div className="mt-2 tabular-nums">{children}</div>
			<p className="text-xs text-muted-foreground mt-auto pt-1">{subText}</p>
		</Card>
	);
}

/** Card naming the country or device with the most traffic and its share. */
function TopEntryCard({
	label,
	icon,
	entry,
	emptyText,
}: {
	label: string;
	icon: ComponentType<SVGProps<SVGSVGElement>>;
	entry: TAnalyticsTopEntry | null;
	emptyText: string;
}) {
	const t = useTranslations('analytics');

	return (
		<SummaryCard
			label={label}
			icon={icon}
			subText={
				entry ? (
					<>
						<span className="font-semibold text-foreground tabular-nums">{entry.share}</span>
						{t('ofTraffic', { pct: '' })}
					</>
				) : (
					emptyText
				)
			}
		>
			{entry ? (
				<AutoFitText text={entry.label} />
			) : (
				<span className="text-2xl font-bold text-muted-foreground/40">···</span>
			)}
		</SummaryCard>
	);
}

/** Change against the period of the same length right before; the tooltip names its figure. */
function ChangeBadge({ current, previous }: { current: number; previous: number | null }) {
	const t = useTranslations('analytics');
	const locale = useLocale();

	if (previous === null || (previous === 0 && current === 0)) return null;

	const trend = current > previous ? 'up' : current < previous ? 'down' : 'flat';
	const label =
		previous === 0
			? t('changeNew')
			: new Intl.NumberFormat(locale, {
					style: 'percent',
					maximumFractionDigits: 0,
					signDisplay: 'exceptZero',
				}).format((current - previous) / previous);
	const Icon = trend === 'down' ? ArrowTrendingDownIcon : ArrowTrendingUpIcon;

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<span
					className={cn(
						'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
						trend === 'up' &&
							'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400',
						trend === 'down' && 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400',
						trend === 'flat' && 'bg-muted text-muted-foreground',
					)}
				>
					{trend !== 'flat' && <Icon className="size-3.5 stroke-2" />}
					{label}
				</span>
			</TooltipTrigger>
			<TooltipContent side="top">
				{t('previousPeriod', { count: previous.toLocaleString(locale) })}
			</TooltipContent>
		</Tooltip>
	);
}

/** The cards of the Pro plan: the figures of the chosen period against the one before it. */
export const AnalyticsSummaryCards = ({
	period,
	totalScans,
	totalVisitors,
	variant = 'scan',
}: AnalyticsSummaryCardsProps) => {
	const t = useTranslations('analytics');
	const locale = useLocale();
	const isLifetime = period.range === 'all';
	const hasData = totalScans > 0 || totalVisitors > 0;
	const noTopEntry = hasData && !isLifetime ? t('noDataInRange') : t('noData');

	const totalLine = (total: number) =>
		!hasData
			? t('noData')
			: isLifetime
				? null
				: t('allTime', { count: total.toLocaleString(locale) });

	return (
		<div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
			<SummaryCard
				label={variant === 'scan' ? t('scansUnit') : t('clicksUnit')}
				icon={EyeIcon}
				subText={totalLine(totalScans)}
			>
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
					<span className="text-2xl font-bold">
						<AnimatedCounter value={period.pageviews} />
					</span>
					<ChangeBadge current={period.pageviews} previous={period.previousPageviews} />
				</div>
			</SummaryCard>

			<SummaryCard
				label={t('visitorsUnit')}
				icon={UserGroupIcon}
				subText={totalLine(totalVisitors)}
			>
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
					<span className="text-2xl font-bold">
						<AnimatedCounter value={period.visitors} />
					</span>
					<ChangeBadge current={period.visitors} previous={period.previousVisitors} />
				</div>
			</SummaryCard>

			<TopEntryCard
				label={t('topCountry')}
				icon={MapPinIcon}
				entry={period.topCountry}
				emptyText={noTopEntry}
			/>
			<TopEntryCard
				label={t('topDevice')}
				icon={DevicePhoneMobileIcon}
				entry={period.topDevice}
				emptyText={noTopEntry}
			/>
		</div>
	);
};

/** The cards of every other plan: the lifetime totals with the last 7 days below them. */
export const AnalyticsLifetimeCards = ({
	summary,
	totalScans,
	totalVisitors,
	variant = 'scan',
}: AnalyticsLifetimeCardsProps) => {
	const t = useTranslations('analytics');
	const hasData = totalScans > 0 || totalVisitors > 0;

	const lastSevenDays = (count: number) =>
		hasData ? (
			<>
				<span className="font-semibold text-foreground tabular-nums">
					<AnimatedCounter value={count} />
				</span>{' '}
				{t('lastSevenDays')}
			</>
		) : (
			t('noData')
		);

	return (
		<div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
			<SummaryCard
				label={variant === 'scan' ? t('totalViews') : t('totalClicks')}
				icon={EyeIcon}
				subText={lastSevenDays(summary.pageviewsLast7Days)}
			>
				<span className="text-2xl font-bold">
					<AnimatedCounter value={totalScans} />
				</span>
			</SummaryCard>

			<SummaryCard
				label={t('totalVisitors')}
				icon={UserGroupIcon}
				subText={lastSevenDays(summary.visitorsLast7Days)}
			>
				<span className="text-2xl font-bold">
					<AnimatedCounter value={totalVisitors} />
				</span>
			</SummaryCard>

			<TopEntryCard
				label={t('topCountry')}
				icon={MapPinIcon}
				entry={summary.topCountry}
				emptyText={t('noData')}
			/>
			<TopEntryCard
				label={t('topDevice')}
				icon={DevicePhoneMobileIcon}
				entry={summary.topDevice}
				emptyText={t('noData')}
			/>
		</div>
	);
};
