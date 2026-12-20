'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ShortUrlStatusFilterSchema } from '@shared/schemas';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { TableCell } from '@/components/ui/table';
import {
	Pagination,
	PaginationContent,
	PaginationEllipsis,
	PaginationItem,
	PaginationLink,
	PaginationNext,
	PaginationPrevious,
} from '@/components/ui/pagination';
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '@/components/ui/empty';
import { LinkIcon, PlusIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/components/ui/button';
import { cn, getPageNumbers } from '@/lib/utils';
import { TableLoader } from '@/components/ui/table-loader';
import {
	useListShortUrlsQuery,
	type ShortUrlFilters as ShortUrlFiltersType,
} from '@/lib/api/url-shortener';
import { ShortUrlFilters } from './ShortUrlFilters';
import { ShortUrlListItem } from './ShortUrlListItem';
import { useRowSelection, type TRowSelection } from '@/hooks/use-row-selection';
import { urlShortenerQueryKeys } from '@/lib/api/url-shortener';
import { BulkActionBar, BulkDeleteButton, SelectPageCheckbox } from '../table-selection';
import { ResizableTableHead, useColumnWidths, type TColumnWidths } from '../column-widths';
import { CreateShortUrlDialog } from './CreateShortUrlDialog';

const ShortUrlTableHeader = ({
	columns,
	pageIds = [],
	selection,
}: {
	columns: TColumnWidths;
	pageIds?: string[];
	selection?: TRowSelection;
}) => {
	const t = useTranslations('shortUrl.table');
	return (
		<TableHeader className="bg-muted sticky top-0 z-10">
			<TableRow>
				<TableHead className="w-[40px] min-w-[40px] max-w-[40px] pr-0">
					{selection && <SelectPageCheckbox ids={pageIds} selection={selection} />}
				</TableHead>
				<ResizableTableHead column="name" columns={columns} autoMaxWidth={280}>
					{t('name')}
				</ResizableTableHead>
				<ResizableTableHead
					column="content"
					columns={columns}
					autoMaxWidth={300}
					className="hidden md:table-cell"
				>
					{t('content')}
				</ResizableTableHead>
				<ResizableTableHead column="status" columns={columns}>
					{t('status')}
				</ResizableTableHead>
				<ResizableTableHead column="views" columns={columns} className="hidden sm:table-cell">
					{t('views')}
				</ResizableTableHead>
				<ResizableTableHead column="created" columns={columns} className="hidden lg:table-cell">
					{t('created')}
				</ResizableTableHead>
				<TableHead className="w-[var(--col-rest,60px)] min-w-[60px] sticky right-0 bg-muted z-20 px-2" />
			</TableRow>
		</TableHeader>
	);
};

const SkeletonRow = () => (
	<TableRow>
		<TableCell className="py-2" />
		<TableCell className="py-2">
			<Skeleton className="h-4 w-32" />
		</TableCell>
		<TableCell className="hidden md:table-cell py-2">
			<Skeleton className="h-4 w-48" />
		</TableCell>
		<TableCell className="py-2">
			<Skeleton className="h-5 w-14 rounded-full" />
		</TableCell>
		<TableCell className="hidden sm:table-cell py-2">
			<Skeleton className="h-4 w-8" />
		</TableCell>
		<TableCell className="hidden lg:table-cell py-2">
			<Skeleton className="h-4 w-20" />
		</TableCell>
		<TableCell className="py-2 px-2 sticky right-0 bg-background">
			<Skeleton className="h-8 w-8 rounded" />
		</TableCell>
	</TableRow>
);

export function ShortUrlList() {
	const t = useTranslations('shortUrl');
	const tBulk = useTranslations('bulkActions');
	const searchParams = useSearchParams();
	const [currentPage, setCurrentPage] = useState(1);
	// Seeded once, in the initializer, so the safety banner's "?status=blocked" link actually lands on
	// a filtered list. Deliberately not synced back to the URL — reading and writing the same param in
	// an effect is how these turn into render loops.
	const [filters, setFilters] = useState<ShortUrlFiltersType>(() => {
		const status = searchParams.get('status');
		const parsed = ShortUrlStatusFilterSchema.safeParse(status);
		return parsed.success && parsed.data !== 'all' ? { status: parsed.data } : {};
	});
	const currentLimit = 10;
	const selection = useRowSelection();
	const { clear: clearSelection } = selection;
	const columns = useColumnWidths('qrcodly:short-url-table-column-widths');

	// a selection only makes sense for the list it was made in
	useEffect(() => clearSelection(), [filters, clearSelection]);

	const {
		data: shortUrls,
		isLoading,
		isError,
		isFetching,
	} = useListShortUrlsQuery(currentPage, currentLimit, filters);

	const isRefetching = isFetching && !isLoading;

	const totalPages = useMemo(
		() => (shortUrls ? Math.ceil(shortUrls.total / currentLimit) : 1),
		[shortUrls, currentLimit],
	);

	useEffect(() => {
		if (!isLoading && currentPage > totalPages) {
			setCurrentPage(Math.max(1, totalPages));
		}
	}, [currentPage, isLoading, totalPages]);

	const handleFiltersChange = (newFilters: ShortUrlFiltersType) => {
		setFilters(newFilters);
		setCurrentPage(1);
	};

	const handlePageChange = (page: number) => {
		if (page !== currentPage && page >= 1 && page <= totalPages) {
			setCurrentPage(page);
		}
	};

	if (isLoading) {
		return (
			<div className="overflow-hidden rounded-lg border">
				<Table style={columns.tableStyle}>
					<ShortUrlTableHeader columns={columns} />
					<TableBody>
						{Array.from({ length: 5 }).map((_, idx) => (
							<SkeletonRow key={idx} />
						))}
					</TableBody>
				</Table>
			</div>
		);
	}

	if (isError || !shortUrls) {
		return (
			<div className="py-12 text-center text-muted-foreground">
				<p>{t('error.load.title')}</p>
			</div>
		);
	}

	const hasActiveFilters = Object.values(filters as Record<string, unknown>).some((value) => {
		if (value == null) {
			return false;
		}

		if (typeof value === 'string') {
			return value.trim() !== '';
		}

		if (Array.isArray(value)) {
			return value.length > 0;
		}

		return true;
	});

	if (!isFetching && shortUrls.data.length === 0) {
		return (
			<div className="space-y-4">
				{hasActiveFilters && (
					<ShortUrlFilters filters={filters} onFiltersChange={handleFiltersChange} />
				)}
				<Empty className="sm:my-12">
					<EmptyHeader>
						<EmptyMedia variant="default">
							<LinkIcon className="w-12 h-12" />
						</EmptyMedia>
						<EmptyTitle>{t('empty.title')}</EmptyTitle>
						<EmptyDescription>{t('empty.description')}</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<CreateShortUrlDialog
							trigger={
								<button type="button" className={cn(buttonVariants(), 'md:flex md:space-x-2')}>
									<PlusIcon className="h-5 w-5" />
									<span>{t('createBtn')}</span>
								</button>
							}
						/>
					</EmptyContent>
				</Empty>
			</div>
		);
	}

	const pageNumbers = getPageNumbers(currentPage, totalPages);
	const selectedCodes = [...selection.selected];

	return (
		<div className={cn('space-y-4', selectedCodes.length > 0 && 'pb-20')}>
			<ShortUrlFilters filters={filters} onFiltersChange={handleFiltersChange} />
			{selectedCodes.length > 0 && (
				<BulkActionBar count={selectedCodes.length} onClear={selection.clear}>
					<BulkDeleteButton
						path="short-url"
						ids={selectedCodes}
						warning={tBulk('warningShortUrls')}
						refetch={[urlShortenerQueryKeys.listShortUrls]}
						onDone={selection.clear}
					/>
				</BulkActionBar>
			)}
			<div className={cn('relative')}>
				{isRefetching && <TableLoader />}
				<div className="overflow-hidden rounded-lg border">
					<Table style={columns.tableStyle}>
						<ShortUrlTableHeader
							columns={columns}
							pageIds={shortUrls.data.map((su) => su.shortCode)}
							selection={selection}
						/>
						<TableBody
							className={cn(
								isRefetching &&
									'pointer-events-none opacity-50 blur-[0.6px] transition-all duration-200',
							)}
						>
							{shortUrls.data.map((su) => (
								<ShortUrlListItem key={su.id} shortUrl={su} selection={selection} />
							))}
						</TableBody>
					</Table>
				</div>
			</div>
			{totalPages > 1 && (
				<Pagination className={cn(isRefetching && 'pointer-events-none opacity-50')}>
					<PaginationContent>
						<PaginationItem>
							<PaginationPrevious
								onClick={currentPage === 1 ? undefined : () => handlePageChange(currentPage - 1)}
								aria-disabled={currentPage === 1}
								tabIndex={currentPage === 1 ? -1 : 0}
								className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}
							/>
						</PaginationItem>
						{pageNumbers.map((pageNumber) => (
							<PaginationItem key={pageNumber}>
								<PaginationLink
									isActive={currentPage === pageNumber}
									onClick={() => handlePageChange(pageNumber)}
								>
									{pageNumber}
								</PaginationLink>
							</PaginationItem>
						))}
						{totalPages > 5 && currentPage < totalPages - 2 && (
							<PaginationItem>
								<PaginationEllipsis />
							</PaginationItem>
						)}
						<PaginationItem>
							<PaginationNext
								onClick={
									currentPage === totalPages ? undefined : () => handlePageChange(currentPage + 1)
								}
								aria-disabled={currentPage === totalPages}
								tabIndex={currentPage === totalPages ? -1 : 0}
								className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''}
							/>
						</PaginationItem>
					</PaginationContent>
				</Pagination>
			)}
		</div>
	);
}
