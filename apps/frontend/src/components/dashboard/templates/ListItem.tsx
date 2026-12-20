'use client';

import { EllipsisVerticalIcon } from '@heroicons/react/24/outline';
import { PencilIcon } from '@heroicons/react/24/solid';
import { Loader2 } from 'lucide-react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import posthog from 'posthog-js';
import { fetchImageAsBase64, formatDate, safeLocalStorage } from '@/lib/utils';
import type { TConfigTemplate, TQrCode } from '@shared/schemas';
import * as Sentry from '@sentry/nextjs';
import { TableCell, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
	useDeleteConfigTemplateMutation,
	useDuplicateConfigTemplateMutation,
	useUpdateConfigTemplateMutation,
} from '@/lib/api/config-template';
import { toast } from '@/components/ui/use-toast';
import { DynamicQrCode } from '@/components/qr-generator/DynamicQrCode';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { Skeleton } from '@/components/ui/skeleton';
import { NameDialog } from '@/components/qr-generator/NameDialog';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { SelectRowCheckbox } from '../table-selection';
import { ResizableTableCell } from '../column-widths';
import type { TRowSelection } from '@/hooks/use-row-selection';

export const TemplateListItem = ({
	template,
	selection,
}: {
	template: Omit<TConfigTemplate, 'isPredefined'>;
	selection?: TRowSelection;
}) => {
	const t = useTranslations();
	const [isDeleting, setIsDeleting] = useState(false);
	const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
	const [nameDialogOpen, setNameDialogOpen] = useState(false);
	const router = useRouter();

	const deleteMutation = useDeleteConfigTemplateMutation();
	const duplicateMutation = useDuplicateConfigTemplateMutation();
	const updateMutation = useUpdateConfigTemplateMutation();

	const qrCodeData = useMemo<Pick<TQrCode, 'config' | 'content'>>(
		() => ({
			config: template.config,
			content: {
				type: 'url',
				data: {
					url: 'https://www.qrcodly.de/',
					isDynamic: false,
				},
			},
		}),
		[template.config],
	);

	const handleDelete = useCallback(() => {
		setIsDeleting(true);
		const toastId = toast({
			title: t('templates.delete.beingDeleted'),
			description: (
				<div className="flex items-center space-x-2">
					<Loader2 className="animate-spin" />
					<span>{t('qrCode.deleting.description')}</span>
				</div>
			),
		});

		deleteMutation.mutate(template.id, {
			onSuccess: () => {
				toastId.dismiss();
				setIsDeleting(false);
				posthog.capture('config-template-deleted', { id: template.id, name: template.name });
			},
			onError: (error) => {
				Sentry.captureException(error);
				toastId.dismiss();
				setIsDeleting(false);
				toast({
					title: t('templates.delete.errorTitle'),
					description: t('templates.delete.errorDescription'),
					variant: 'destructive',
				});
			},
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [template]);

	const handleDuplicate = useCallback(() => {
		duplicateMutation.mutate(template.id, {
			onSuccess: () => {
				posthog.capture('config-template-duplicated', { id: template.id });
				toast({ title: t('general.duplicated'), duration: 3000 });
			},
			onError: (error) => {
				Sentry.captureException(error);
				posthog.capture('error:config-template-duplicated', { id: template.id, error });
				toast({
					title: t('general.duplicateError'),
					variant: 'destructive',
					duration: 5000,
				});
			},
		});
	}, [template.id, duplicateMutation, t]);

	const handleUpdate = useCallback(
		(newName: string) => {
			updateMutation.mutate({ configTemplateId: template.id, data: { name: newName } });
		},
		[template.id, updateMutation],
	);

	const qrCodeFromTemplate = useCallback(async () => {
		const configToSave = template.config;
		try {
			if (configToSave.image) {
				configToSave.image = await fetchImageAsBase64(configToSave.image);
			}
			posthog.capture('create-qr-code-from-config-template', {
				id: template.id,
				templateName: template.name,
			});
		} catch {}
		safeLocalStorage.setItem('unsavedQrConfig', JSON.stringify(configToSave));
		router.push('/');
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return (
		<>
			<TableRow
				data-state={selection?.selected.has(template.id) ? 'selected' : undefined}
				className={cn(isDeleting && 'opacity-50')}
			>
				<TableCell className="w-[40px] min-w-[40px] max-w-[40px] py-2 pr-0">
					{selection && <SelectRowCheckbox id={template.id} selection={selection} />}
				</TableCell>
				<ResizableTableCell column="preview" className="py-2 pr-2">
					<HoverCard openDelay={200} closeDelay={100}>
						<HoverCardTrigger asChild>
							<Link
								href={`/dashboard/templates/${template.id}/edit`}
								className="flex items-center gap-2"
							>
								<div className="size-14 shrink-0 overflow-hidden rounded">
									{template.previewImage ? (
										<Image
											src={template.previewImage}
											width={56}
											height={56}
											alt="Template preview"
											className="size-14 object-cover"
											loading="lazy"
											unoptimized
										/>
									) : (
										<DynamicQrCode qrCode={qrCodeData} additionalStyles="max-h-14 max-w-14" />
									)}
								</div>
							</Link>
						</HoverCardTrigger>
						<HoverCardContent side="right" className="w-auto p-2">
							<Link href={`/dashboard/templates/${template.id}/edit`}>
								<div className="h-[200px] w-[200px] overflow-hidden rounded">
									{template.previewImage ? (
										<Image
											src={template.previewImage}
											width={200}
											height={200}
											alt="Template preview"
											className="h-[200px] w-[200px] object-cover"
											unoptimized
										/>
									) : (
										<DynamicQrCode
											qrCode={qrCodeData}
											additionalStyles="max-h-[200px] max-w-[200px]"
										/>
									)}
								</div>
							</Link>
						</HoverCardContent>
					</HoverCard>
				</ResizableTableCell>

				<ResizableTableCell column="name" className="py-2">
					<div className="flex items-center gap-2 min-w-0">
						<div
							className="group relative min-w-0 cursor-pointer"
							onClick={(e) => {
								e.preventDefault();
								e.stopPropagation();
								setNameDialogOpen(true);
							}}
						>
							<div className="flex items-center gap-2 min-w-0">
								<span className="truncate text-sm font-medium">
									{template.name && template.name !== '' ? (
										template.name
									) : (
										<span className="text-muted-foreground">{t('general.noName')}</span>
									)}
								</span>
								<Button
									size="icon"
									variant="ghost"
									className="hidden group-hover:inline-flex h-5 w-5 shrink-0"
								>
									<PencilIcon className="size-3" />
								</Button>
							</div>
						</div>
					</div>
				</ResizableTableCell>

				<ResizableTableCell
					column="created"
					className="hidden md:table-cell py-2 text-sm text-muted-foreground"
				>
					{formatDate(template.createdAt)}
				</ResizableTableCell>

				<TableCell className="py-2 px-2 text-right sticky right-0 sticky-action-cell">
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" className="h-8 w-8 p-0" disabled={isDeleting}>
								<EllipsisVerticalIcon className="size-6" />
								<span className="sr-only">Toggle menu</span>
							</Button>
						</DropdownMenuTrigger>

						<DropdownMenuContent align="end">
							<DropdownMenuLabel>{t('qrCode.actionsMenu.title')}</DropdownMenuLabel>
							<DropdownMenuSeparator />

							<DropdownMenuItem asChild>
								<span className="cursor-pointer" onClick={qrCodeFromTemplate}>
									{t('templates.actionsMenu.qrCodeFromTemplate')}
								</span>
							</DropdownMenuItem>

							<DropdownMenuItem asChild>
								<Link className="cursor-pointer" href={`/dashboard/templates/${template.id}/edit`}>
									{t('qrCode.actionsMenu.edit')}
								</Link>
							</DropdownMenuItem>

							<DropdownMenuItem onClick={handleDuplicate} className="cursor-pointer">
								{t('general.duplicate')}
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
										{t('templates.confirmPopup.confirmBtn')}
									</DropdownMenuItem>
								</AlertDialogTrigger>
								<AlertDialogContent onClick={(e) => e.stopPropagation()}>
									<AlertDialogHeader>
										<AlertDialogTitle>{t('templates.confirmPopup.title')}</AlertDialogTitle>
										<AlertDialogDescription>
											{t('templates.confirmPopup.description')}
										</AlertDialogDescription>
									</AlertDialogHeader>
									<AlertDialogFooter>
										<AlertDialogCancel asChild>
											<Button variant="secondary" onClick={(e) => e.stopPropagation()}>
												{t('templates.confirmPopup.cancelBtn')}
											</Button>
										</AlertDialogCancel>
										<Button
											variant="destructive"
											onClick={(e) => {
												e.preventDefault();
												e.stopPropagation();
												handleDelete();
												setShowDeleteConfirm(false);
											}}
										>
											{t('templates.confirmPopup.confirmBtn')}
										</Button>
									</AlertDialogFooter>
								</AlertDialogContent>
							</AlertDialog>
						</DropdownMenuContent>
					</DropdownMenu>
				</TableCell>
			</TableRow>
			<NameDialog
				dialogHeadline={t('templates.update.updateName.title')}
				placeholder={t('templates.update.updateName.placeholder')}
				isOpen={nameDialogOpen}
				setIsOpen={setNameDialogOpen}
				onSubmit={handleUpdate}
				defaultValue={template.name ?? ''}
			/>
		</>
	);
};

export const SkeletonTemplateListItem = () => {
	return (
		<TableRow>
			<TableCell className="py-2" />
			<TableCell className="py-2">
				<Skeleton className="size-14 rounded" />
			</TableCell>
			<TableCell className="py-2">
				<Skeleton className="h-4 w-32" />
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
