'use client';

import { CalendarDaysIcon } from '@heroicons/react/24/outline';
import { useTranslations } from 'next-intl';
import { ANALYTICS_RANGES, type TAnalyticsRange } from '@shared/schemas';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';

/** Picks the period every figure of the analytics section covers. */
export const AnalyticsRangeSelect = ({
	value,
	onChange,
}: {
	value: TAnalyticsRange;
	onChange: (range: TAnalyticsRange) => void;
}) => {
	const t = useTranslations('analytics.range');

	return (
		<Select value={value} onValueChange={(next) => onChange(next as TAnalyticsRange)}>
			<SelectTrigger
				aria-label={t('label')}
				className="w-auto min-w-[200px] gap-2 bg-background py-2 [&>span]:flex-1 [&>span]:text-left"
			>
				<CalendarDaysIcon className="size-4 text-muted-foreground" />
				<SelectValue />
			</SelectTrigger>
			<SelectContent align="end">
				{ANALYTICS_RANGES.map((option) => (
					<SelectItem key={option} value={option}>
						{t(option)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
};
