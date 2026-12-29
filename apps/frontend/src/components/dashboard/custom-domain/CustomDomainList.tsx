'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useListCustomDomainsQuery, useDefaultCustomDomainQuery } from '@/lib/api/custom-domain';
import { CustomDomainListItem } from './CustomDomainListItem';
import { SystemDomainListItem } from './SystemDomainListItem';
import { Skeleton } from '@/components/ui/skeleton';
import {
	Empty,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
	EmptyDescription,
} from '@/components/ui/empty';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
	Pagination,
	PaginationContent,
	PaginationItem,
	PaginationNext,
	PaginationPrevious,
} from '@/components/ui/pagination';
import { AlertCircle, Globe } from 'lucide-react';
import { TableLoader } from '@/components/ui/table-loader';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { getSystemDomain } from '@/lib/utils';
import { useHasProPlan } from '@/hooks/useHasProPlan';
import { DomainSlotsSummary } from './DomainSlotsSummary';
import { ResizableTableHead, useColumnWidths } from '../column-widths';

const ITEMS_PER_PAGE = 10;

export function CustomDomainList() {
	const t = useTranslations('settings.domains');
	const { hasProPlan } = useHasProPlan();
	const columns = useColumnWidths('qrcodly:custom-domain-table-column-widths');
	const searchParams = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();

	const currentPage = Math.max(1, Number(searchParams.get('page')) || 1);
	const { data, isLoading, isFetching, error } = useListCustomDomainsQuery(
		currentPage,
		ITEMS_PER_PAGE,
	);
	const isRefetching = isFetching && !isLoading;
	const { data: defaultDomain } = useDefaultCustomDomainQuery();

	const systemDomain = getSystemDomain();
	// System domain is default if no custom domain is set as default
	const isSystemDomainDefault = !defaultDomain;

	const handlePageChange = (newPage: number) => {
		const params = new URLSearchParams(searchParams.toString());
		params.set('page', String(newPage));
		router.push(`${pathname}?${params.toString()}`);
	};

	if (isLoading) {
		return (
			<div className="space-y-4">
				{[...Array(3)].map((_, i) => (
					<Skeleton key={i} className="h-16 w-full" />
				))}
			</div>
		);
	}

	if (error) {
		return (
			<Empty>
				<EmptyHeader>
					<EmptyMedia>
						<Globe className="h-12 w-12 text-muted-foreground" />
					</EmptyMedia>
					<EmptyTitle>{t('errorTitle')}</EmptyTitle>
					<EmptyDescription>{error.message}</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	const domains = data?.data ?? [];
	const pagination = data?.pagination;
	const hasDisabledDomains = domains.some((d) => !d.isEnabled);
	// With Pro still active, a disabled domain means the extra slots lapsed rather than the plan —
	// two very different fixes, so the alert has to say which one it is.
	const disabledBecauseSlotsLapsed = hasDisabledDomains && hasProPlan;

	return (
		<div className="space-y-4">
			{hasDisabledDomains && (
				<Alert variant="destructive">
					<AlertCircle className="h-4 w-4" />
					<AlertTitle>
						{disabledBecauseSlotsLapsed ? t('addon.slotsLapsedTitle') : t('domainsDisabledTitle')}
					</AlertTitle>
					<AlertDescription>
						{disabledBecauseSlotsLapsed
							? t('addon.slotsLapsedDescription')
							: t('domainsDisabledDescription')}
					</AlertDescription>
				</Alert>
			)}
			<DomainSlotsSummary />
			<div className={cn('relative')}>
				{isRefetching && <TableLoader />}
				<div className="overflow-hidden rounded-lg border">
					<Table style={columns.tableStyle}>
						<TableHeader className="bg-muted sticky top-0 z-10">
							<TableRow>
								<ResizableTableHead column="domain" columns={columns}>
									{t('domain')}
								</ResizableTableHead>
								<ResizableTableHead column="dnsStatus" columns={columns}>
									{t('dnsStatus')}
								</ResizableTableHead>
								<ResizableTableHead column="status" columns={columns}>
									{t('status')}
								</ResizableTableHead>
								<ResizableTableHead column="createdAt" columns={columns}>
									{t('createdAt')}
								</ResizableTableHead>
								<TableHead className="w-[var(--col-rest,100px)] min-w-[100px] sticky right-0 bg-muted z-20 px-2">
									{t('actions')}
								</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody
							className={cn(
								isRefetching &&
									'pointer-events-none opacity-50 blur-[0.6px] transition-all duration-200',
							)}
						>
							{/* System domain always shown first */}
							<SystemDomainListItem systemDomain={systemDomain} isDefault={isSystemDomainDefault} />
							{/* Custom domains */}
							{domains.map((domain) => (
								<CustomDomainListItem key={domain.id} domain={domain} />
							))}
						</TableBody>
					</Table>
				</div>
				{pagination && pagination.totalPages > 1 && (
					<Pagination>
						<PaginationContent>
							<PaginationItem>
								<PaginationPrevious
									href="#"
									onClick={(e) => {
										e.preventDefault();
										if (currentPage > 1) handlePageChange(currentPage - 1);
									}}
									aria-disabled={currentPage <= 1}
									className={currentPage <= 1 ? 'pointer-events-none opacity-50' : ''}
								/>
							</PaginationItem>
							<PaginationItem>
								<span className="px-4 py-2 text-sm">
									{t('pageInfo', {
										current: currentPage,
										total: pagination.totalPages,
									})}
								</span>
							</PaginationItem>
							<PaginationItem>
								<PaginationNext
									onClick={(e) => {
										e.preventDefault();
										if (currentPage < pagination.totalPages) handlePageChange(currentPage + 1);
									}}
									aria-disabled={currentPage >= pagination.totalPages}
									className={
										currentPage >= pagination.totalPages ? 'pointer-events-none opacity-50' : ''
									}
								/>
							</PaginationItem>
						</PaginationContent>
					</Pagination>
				)}
			</div>
		</div>
	);
}
