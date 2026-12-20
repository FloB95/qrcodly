'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { TableCell, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { EllipsisVerticalIcon } from '@heroicons/react/24/outline';
import { EyeIcon } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ShortUrlDisplay } from '../qrCode/content-renderers/ShortUrlDisplay';
import {
	useDeleteShortUrlMutation,
	useDuplicateShortUrlMutation,
	useGetViewsFromShortCodeQuery,
	useToggleActiveStateMutation,
	useUpdateShortUrlNameMutation,
} from '@/lib/api/url-shortener';
import { formatDate } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';
import { EditShortUrlDialog } from './EditShortUrlDialog';
import { DeleteShortUrlDialog } from './DeleteShortUrlDialog';
import { ShortUrlAliasDialog } from './alias/ShortUrlAliasDialog';
import { ShortUrlNameCell } from './ShortUrlNameCell';
import { NameDialog } from '@/components/qr-generator/NameDialog';
import type { TShortUrlWithCustomDomainResponseDto } from '@shared/schemas';
import posthog from 'posthog-js';
import * as Sentry from '@sentry/nextjs';
import type { ApiError } from '@/lib/api/ApiError';
import type { TRowSelection } from '@/hooks/use-row-selection';
import { SelectRowCheckbox } from '../table-selection';
import { ResizableTableCell } from '../column-widths';

interface ShortUrlListItemProps {
	shortUrl: TShortUrlWithCustomDomainResponseDto;
	selection?: TRowSelection;
}

const stopContextMenu = (e: React.MouseEvent) => e.stopPropagation();

export function ShortUrlListItem({ shortUrl, selection }: ShortUrlListItemProps) {
	const t = useTranslations('shortUrl');
	const tGeneral = useTranslations('general');
	const router = useRouter();
	const [editOpen, setEditOpen] = useState(false);
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [nameDialogOpen, setNameDialogOpen] = useState(false);
	const [aliasOpen, setAliasOpen] = useState(false);

	const deleteMutation = useDeleteShortUrlMutation();
	const duplicateMutation = useDuplicateShortUrlMutation();
	const toggleMutation = useToggleActiveStateMutation();
	const updateNameMutation = useUpdateShortUrlNameMutation();
	const { data: viewsData, isLoading: viewsLoading } = useGetViewsFromShortCodeQuery(
		shortUrl.shortCode,
	);

	const handleDelete = () => {
		deleteMutation.mutate(shortUrl.shortCode, {
			onSuccess: () => {
				posthog.capture('short-url-deleted', {
					shortCode: shortUrl.shortCode,
				});
				toast({ title: t('delete.success') });
				setDeleteOpen(false);
			},
			onError: (e) => {
				const error = e as ApiError;
				if (error.code === 0 || error.code >= 500) {
					Sentry.captureException(error, {
						extra: {
							shortCode: shortUrl.shortCode,
							error: { code: error.code, message: error.message },
						},
					});
				}
				posthog.capture('error:short-url-deleted', {
					shortCode: shortUrl.shortCode,
					error: { code: error.code, message: error.message },
				});
				toast({
					variant: 'destructive',
					title: t('error.delete.title'),
					description: error.message,
				});
			},
		});
	};

	const handleToggle = () => {
		toggleMutation.mutate(shortUrl.shortCode, {
			onSuccess: () => {
				posthog.capture('short-url-toggled', {
					shortCode: shortUrl.shortCode,
					isActive: !shortUrl.isActive,
				});
			},
			onError: (e) => {
				const error = e as ApiError;
				// stale list data can still offer the toggle; say what actually happened
				if (error.errorCode === 'SHORT_URL_BLOCKED') {
					toast({
						title: t('error.blocked.title'),
						description: t('error.blocked.message'),
						variant: 'destructive',
					});
					return;
				}
				Sentry.captureException(error);
				toast({
					title: t('error.toggleActiveState.title'),
					description: t('error.toggleActiveState.message'),
					variant: 'destructive',
				});
			},
		});
	};

	const handleDuplicate = () => {
		duplicateMutation.mutate(shortUrl.shortCode, {
			onSuccess: () => {
				posthog.capture('short-url-duplicated', { shortCode: shortUrl.shortCode });
				toast({ title: tGeneral('duplicated'), duration: 3000 });
			},
			onError: (e) => {
				const error = e as ApiError;
				if (error.errorCode === 'SHORT_URL_BLOCKED') {
					toast({
						title: t('error.blocked.title'),
						description: t('error.blocked.message'),
						variant: 'destructive',
					});
					return;
				}
				Sentry.captureException(error);
				posthog.capture('error:short-url-duplicated', {
					shortCode: shortUrl.shortCode,
					error,
				});
				toast({
					title: tGeneral('duplicateError'),
					variant: 'destructive',
					duration: 5000,
				});
			},
		});
	};

	const handleUpdateName = (name: string) => {
		updateNameMutation.mutate(
			{ shortCode: shortUrl.shortCode, name: name || null },
			{
				onError: (error) => {
					Sentry.captureException(error);
					toast({
						title: t('error.update.title'),
						variant: 'destructive',
					});
				},
			},
		);
	};

	// We disabled this link and the API refuses to switch it back on, so the UI must not offer it.
	const isBlocked = shortUrl.safetyStatus === 'blocked';

	const menuItems = (Component: typeof DropdownMenuItem | typeof ContextMenuItem) => (
		<>
			<Component
				onClick={() => router.push(`/dashboard/short-urls/${shortUrl.shortCode}`)}
				className="cursor-pointer"
			>
				{t('viewDetails')}
			</Component>
			<Component onClick={() => setEditOpen(true)} className="cursor-pointer">
				{tGeneral('edit')}
			</Component>
			{shortUrl.customDomain && (
				<Component onClick={() => setAliasOpen(true)} className="cursor-pointer">
					{shortUrl.alias ? t('alias.menuChange') : t('alias.menuSet')}
				</Component>
			)}
			<Component onClick={handleDuplicate} className="cursor-pointer" disabled={isBlocked}>
				{tGeneral('duplicate')}
			</Component>
			<Component onClick={handleToggle} className="cursor-pointer" disabled={isBlocked}>
				{shortUrl.isActive ? t('status.disable') : t('status.enable')}
			</Component>
			{isBlocked && (
				<div className="px-2 py-1.5 text-xs text-muted-foreground max-w-[16rem]">
					{t('safety.blocked.menuHint')}
				</div>
			)}
			<Component onClick={() => setDeleteOpen(true)} className="cursor-pointer text-destructive">
				{tGeneral('delete')}
			</Component>
		</>
	);

	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>
				<TableRow
					data-state={selection?.selected.has(shortUrl.shortCode) ? 'selected' : undefined}
					className={shortUrl.isActive === false ? 'opacity-60' : ''}
				>
					<TableCell className="w-[40px] min-w-[40px] max-w-[40px] py-2 pr-0">
						{selection && <SelectRowCheckbox id={shortUrl.shortCode} selection={selection} />}
					</TableCell>
					{/* Name */}
					<ShortUrlNameCell shortUrl={shortUrl} onEditName={() => setNameDialogOpen(true)} />

					{/* Content (Short URL + Destination) */}
					<ResizableTableCell
						column="content"
						autoMaxWidth={300}
						className="hidden md:table-cell py-2"
					>
						<div className="truncate text-sm text-foreground">
							<ShortUrlDisplay shortUrl={shortUrl} destinationUrl={shortUrl.destinationUrl} />
						</div>
					</ResizableTableCell>

					{/* Status */}
					<ResizableTableCell column="status" className="py-2">
						{isBlocked ? (
							<Tooltip>
								<TooltipTrigger asChild>
									<Badge variant="destructive" className="text-xs">
										{t('status.blocked')}
									</Badge>
								</TooltipTrigger>
								<TooltipContent side="top" className="max-w-xs">
									{t('safety.blocked.tooltip')}
								</TooltipContent>
							</Tooltip>
						) : (
							<Badge variant={shortUrl.isActive ? 'blue' : 'outline'} className="text-xs">
								{shortUrl.isActive ? t('status.active') : t('status.inactive')}
							</Badge>
						)}
					</ResizableTableCell>

					{/* Views */}
					<ResizableTableCell column="views" className="hidden sm:table-cell py-2">
						{viewsLoading ? (
							<div className="flex items-center gap-1 text-sm">
								<EyeIcon className="size-3.5 text-muted-foreground" />
								<Loader2 className="size-3.5 animate-spin text-muted-foreground" />
							</div>
						) : (
							viewsData?.views !== undefined && (
								<Tooltip>
									<TooltipTrigger asChild>
										<div className="flex items-center gap-1 text-sm">
											<EyeIcon className="size-3.5 text-muted-foreground" />
											<span>{viewsData.views}</span>
										</div>
									</TooltipTrigger>
									<TooltipContent side="top">
										{viewsData.views} {t('table.views')}
									</TooltipContent>
								</Tooltip>
							)
						)}
					</ResizableTableCell>

					{/* Created */}
					<ResizableTableCell
						column="created"
						className="hidden lg:table-cell py-2 text-sm text-muted-foreground"
					>
						{formatDate(shortUrl.createdAt)}
					</ResizableTableCell>

					{/* Actions */}
					<TableCell
						className="py-2 px-2 text-right sticky right-0 sticky-action-cell"
						onContextMenu={stopContextMenu}
					>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button variant="ghost" size="icon" className="h-8 w-8">
									<EllipsisVerticalIcon className="size-5" />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">{menuItems(DropdownMenuItem)}</DropdownMenuContent>
						</DropdownMenu>
					</TableCell>
				</TableRow>
			</ContextMenuTrigger>

			<ContextMenuContent>{menuItems(ContextMenuItem)}</ContextMenuContent>

			<EditShortUrlDialog shortUrl={shortUrl} open={editOpen} onOpenChange={setEditOpen} />
			<DeleteShortUrlDialog
				open={deleteOpen}
				onOpenChange={setDeleteOpen}
				onConfirm={handleDelete}
				isDeleting={deleteMutation.isPending}
				alias={shortUrl.alias}
			/>
			{shortUrl.customDomain && (
				<ShortUrlAliasDialog
					open={aliasOpen}
					onOpenChange={setAliasOpen}
					shortCode={shortUrl.shortCode}
					currentAlias={shortUrl.alias}
					customDomain={shortUrl.customDomain}
				/>
			)}
			<NameDialog
				dialogHeadline={t('edit.title')}
				placeholder={t('create.namePlaceholder')}
				isOpen={nameDialogOpen}
				setIsOpen={setNameDialogOpen}
				onSubmit={handleUpdateName}
				defaultValue={shortUrl.name ?? ''}
			/>
		</ContextMenu>
	);
}
