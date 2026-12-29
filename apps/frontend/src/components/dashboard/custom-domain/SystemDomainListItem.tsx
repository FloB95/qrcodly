'use client';

import { useTranslations } from 'next-intl';
import { TableCell, TableRow } from '@/components/ui/table';
import { ResizableTableCell } from '../column-widths';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useClearDefaultCustomDomainMutation } from '@/lib/api/custom-domain';
import { toast } from '@/components/ui/use-toast';
import * as Sentry from '@sentry/nextjs';
import posthog from 'posthog-js';

interface SystemDomainListItemProps {
	systemDomain: string;
	isDefault: boolean;
}

export function SystemDomainListItem({ systemDomain, isDefault }: SystemDomainListItemProps) {
	const t = useTranslations('settings.domains');
	const clearDefaultMutation = useClearDefaultCustomDomainMutation();

	const handleSetAsDefault = () => {
		clearDefaultMutation.mutate(undefined, {
			onSuccess: () => {
				toast({
					title: t('defaultCleared'),
					description: t('defaultClearedDescription'),
				});
				posthog.capture('custom-domain:set-system-default');
			},
			onError: (error) => {
				toast({
					title: t('errorTitle'),
					description: error.message,
					variant: 'destructive',
				});
				Sentry.captureException(error);
				posthog.capture('error:custom-domain-set-system-default', {
					errorMessage: error.message,
					errorName: error.name,
				});
			},
		});
	};

	return (
		<TableRow className="transition-opacity duration-200 hover:bg-muted/40 bg-muted/20">
			<ResizableTableCell column="domain" className="font-medium">
				<div className="flex items-center gap-2">
					{systemDomain}
					<Badge variant="secondary" className="text-xs">
						{t('systemDomain')}
					</Badge>
					{isDefault && (
						<Badge variant="outline" className="text-xs gap-1">
							<Star className="h-3 w-3 fill-current" />
							{t('default')}
						</Badge>
					)}
				</div>
			</ResizableTableCell>
			<ResizableTableCell column="dnsStatus">
				<div className="flex items-center gap-1">
					<CheckCircle className="size-4 shrink-0 text-green-500" />
					<span className="truncate text-xs capitalize">{t(`sslStatus.active`)}</span>
				</div>
			</ResizableTableCell>
			<ResizableTableCell column="status">
				<Badge variant="blue">{t('ready')}</Badge>
			</ResizableTableCell>
			<ResizableTableCell column="createdAt" className="text-muted-foreground">
				-
			</ResizableTableCell>
			<TableCell className="px-2 sticky right-0 sticky-action-cell bg-muted/20">
				{!isDefault && (
					<Button
						variant="ghost"
						size="sm"
						onClick={handleSetAsDefault}
						disabled={clearDefaultMutation.isPending}
					>
						{t('setAsDefault')}
					</Button>
				)}
			</TableCell>
		</TableRow>
	);
}
