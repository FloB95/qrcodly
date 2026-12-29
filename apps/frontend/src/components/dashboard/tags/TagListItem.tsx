'use client';

import { useState } from 'react';
import { TableCell, TableRow } from '@/components/ui/table';
import { ResizableTableCell } from '../column-widths';
import { Button } from '@/components/ui/button';
import { EllipsisVerticalIcon, QrCodeIcon } from '@heroicons/react/24/outline';
import { useTranslations } from 'next-intl';
import { formatDate } from '@/lib/utils';
import type { TTagResponseDto } from '@shared/schemas';
import { TagEditDialog } from './TagEditDialog';
import { useDeleteTagMutation } from '@/lib/api/tag';
import { toast } from '@/components/ui/use-toast';
import posthog from 'posthog-js';
import * as Sentry from '@sentry/nextjs';
import type { ApiError } from '@/lib/api/ApiError';
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';

type TagListItemProps = {
	tag: TTagResponseDto;
};

export const TagListItem = ({ tag }: TagListItemProps) => {
	const t = useTranslations('tags');
	const tGeneral = useTranslations('general');
	const [editOpen, setEditOpen] = useState(false);
	const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
	const deleteMutation = useDeleteTagMutation();

	const handleDelete = async () => {
		try {
			await deleteMutation.mutateAsync(tag.id);
			posthog.capture('tag-deleted', { id: tag.id, name: tag.name });
			toast({
				title: t('toast.deletedTitle'),
				description: t('toast.deletedDescription'),
				duration: 5000,
			});
		} catch (e: unknown) {
			const error = e as ApiError;

			if (error.code === 0 || error.code >= 500) {
				Sentry.captureException(error, { extra: { id: tag.id, name: tag.name } });
			}

			posthog.capture('error:tag-deleted', {
				id: tag.id,
				error: { code: error.code, message: error.message },
			});

			toast({
				variant: 'destructive',
				title: t('toast.deleteErrorTitle'),
				description: error.message,
				duration: 5000,
			});
		}
	};

	return (
		<>
			<TableRow>
				{/* Color */}
				<ResizableTableCell column="color" className="py-2">
					<div className="size-6 rounded-full border" style={{ backgroundColor: tag.color }} />
				</ResizableTableCell>

				{/* Name */}
				<ResizableTableCell column="name" className="py-2">
					<span className="text-sm font-medium">{tag.name}</span>
				</ResizableTableCell>

				{/* Usage */}
				<ResizableTableCell column="usage" className="py-2">
					{(tag.qrCodeCount ?? 0) > 0 ? (
						<div className="flex items-center gap-1.5 text-sm text-muted-foreground">
							<QrCodeIcon className="size-4 shrink-0" />
							<span className="truncate">
								{tag.qrCodeCount} {t('table.qrCodes')}
							</span>
						</div>
					) : (
						<span className="text-sm text-muted-foreground">—</span>
					)}
				</ResizableTableCell>

				{/* Created Date */}
				<ResizableTableCell
					column="created"
					className="hidden md:table-cell py-2 text-sm text-muted-foreground"
				>
					{formatDate(tag.createdAt)}
				</ResizableTableCell>

				{/* Actions */}
				<TableCell className="py-2 px-2 text-right sticky right-0 sticky-action-cell">
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" className="h-8 w-8 p-0">
								<EllipsisVerticalIcon className="size-6" />
								<span className="sr-only">Toggle menu</span>
							</Button>
						</DropdownMenuTrigger>

						<DropdownMenuContent align="end">
							<DropdownMenuLabel>{t('actionsMenu.title')}</DropdownMenuLabel>
							<DropdownMenuSeparator />

							<DropdownMenuItem className="cursor-pointer" onSelect={() => setEditOpen(true)}>
								{tGeneral('edit')}
							</DropdownMenuItem>

							<DropdownMenuSeparator />
							<AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
								<AlertDialogTrigger
									className="cursor-pointer"
									asChild
									onClick={(e) => e.stopPropagation()}
								>
									<DropdownMenuItem
										className="text-destructive focus:text-destructive"
										onSelect={(e) => {
											e.preventDefault();
											e.stopPropagation();
										}}
									>
										{tGeneral('delete')}
									</DropdownMenuItem>
								</AlertDialogTrigger>
								<AlertDialogContent onClick={(e) => e.stopPropagation()}>
									<AlertDialogHeader>
										<AlertDialogTitle>{t('deleteConfirmTitle')}</AlertDialogTitle>
										<AlertDialogDescription>{t('deleteConfirmDescription')}</AlertDialogDescription>
									</AlertDialogHeader>
									<AlertDialogFooter>
										<AlertDialogCancel asChild>
											<Button variant="secondary" onClick={(e) => e.stopPropagation()}>
												{tGeneral('cancel')}
											</Button>
										</AlertDialogCancel>
										<Button
											variant="destructive"
											onClick={(e) => {
												e.preventDefault();
												e.stopPropagation();
												void handleDelete();
												setShowDeleteConfirm(false);
											}}
										>
											{tGeneral('delete')}
										</Button>
									</AlertDialogFooter>
								</AlertDialogContent>
							</AlertDialog>
						</DropdownMenuContent>
					</DropdownMenu>
				</TableCell>
			</TableRow>

			<TagEditDialog tag={tag} open={editOpen} onOpenChange={setEditOpen} />
		</>
	);
};

export const SkeletonTagListItem = () => {
	return (
		<TableRow>
			<TableCell className="py-2">
				<Skeleton className="size-6 rounded-full" />
			</TableCell>
			<TableCell className="py-2">
				<Skeleton className="h-4 w-32" />
			</TableCell>
			<TableCell className="py-2">
				<Skeleton className="h-4 w-20" />
			</TableCell>
			<TableCell className="hidden md:table-cell py-2">
				<Skeleton className="h-4 w-20" />
			</TableCell>
			<TableCell className="py-2 px-2 sticky right-0 bg-background">
				<Skeleton className="h-8 w-8 rounded" />
			</TableCell>
		</TableRow>
	);
};
