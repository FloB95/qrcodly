'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { TableCell, TableRow } from '@/components/ui/table';
import { ResizableTableCell } from '../column-widths';
import { Badge } from '@/components/ui/badge';
import { CustomDomainListItemActions } from './CustomDomainListItemActions';
import { useCustomDomainMutations } from './hooks/useCustomDomainMutations';
import type { TCustomDomainResponseDto } from '@shared/schemas';
import { cn } from '@/lib/utils';
import { CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { StarIcon } from '@heroicons/react/24/solid';

interface CustomDomainListItemProps {
	domain: TCustomDomainResponseDto;
}

/**
 * Maps verification phase and status to display info.
 */
function getVerificationStatusInfo(domain: TCustomDomainResponseDto) {
	// Fully verified - SSL is active
	if (domain.sslStatus === 'active') {
		return { icon: CheckCircle, color: 'text-green-500', label: 'active', badge: 'ready' };
	}

	// Phase 1: DNS verification
	if (domain.verificationPhase === 'dns_verification') {
		const verifiedCount = (domain.ownershipTxtVerified ? 1 : 0) + (domain.cnameVerified ? 1 : 0);
		if (verifiedCount === 0) {
			return { icon: Clock, color: 'text-yellow-500', label: 'dnsSetup', badge: 'dnsSetup' };
		}
		return {
			icon: Clock,
			color: 'text-yellow-500',
			label: 'dnsPartial',
			badge: 'dnsPartial',
			count: verifiedCount,
		};
	}

	// Phase 2: Cloudflare SSL
	if (domain.verificationPhase === 'cloudflare_ssl') {
		if (
			domain.sslStatus === 'validation_timed_out' ||
			domain.sslStatus === 'expired' ||
			domain.sslStatus === 'deleted'
		) {
			return { icon: AlertCircle, color: 'text-red-500', label: 'error', badge: 'error' };
		}
		return { icon: Clock, color: 'text-yellow-500', label: 'sslPending', badge: 'sslPending' };
	}

	// Fallback
	return { icon: Clock, color: 'text-muted-foreground', label: 'unknown', badge: 'setup' };
}

export function CustomDomainListItem({ domain }: CustomDomainListItemProps) {
	const t = useTranslations('settings.domains');
	const searchParams = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();

	const {
		isDeleting,
		isVerifying,
		isSettingDefault,
		handleDelete,
		handleVerify,
		handleSetDefault,
	} = useCustomDomainMutations(domain);

	const formattedDate = new Date(domain.createdAt).toLocaleDateString();

	// Domain is fully ready when SSL is active
	const isFullyVerified = domain.sslStatus === 'active';

	// Check if this domain should auto-show instructions (from URL param)
	const showInstructionsId = searchParams.get('showInstructions');
	const shouldAutoShowInstructions = showInstructionsId === domain.id;

	// Clear the URL param when instructions are shown
	const clearShowInstructionsParam = () => {
		const params = new URLSearchParams(searchParams.toString());
		params.delete('showInstructions');
		const newUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
		router.replace(newUrl);
	};

	const statusInfo = getVerificationStatusInfo(domain);
	const StatusIcon = statusInfo.icon;
	// Cloudflare names the CA it tried: "...or add records for this authority (ssl.com)"
	const caaAuthority = domain.validationErrors
		?.find((error) => error.includes('CAA'))
		?.match(/\(([^()\s]+)\)/)?.[1];
	const otherValidationErrors = (domain.validationErrors ?? []).filter(
		(error) => !caaAuthority || !error.includes('CAA'),
	);

	const isDisabled = !domain.isEnabled;

	return (
		<TableRow
			className={cn(
				'transition-opacity duration-200 hover:bg-muted/40',
				isDeleting && 'opacity-50 pointer-events-none',
				isDisabled && 'opacity-50',
			)}
		>
			<ResizableTableCell column="domain" className="font-medium whitespace-normal">
				<div className="flex flex-col gap-1">
					<div className="flex items-center gap-2">
						<span className={cn(isDisabled && 'text-muted-foreground')}>{domain.domain}</span>
						{domain.isDefault && (
							<Badge variant="outline" className="text-xs gap-1">
								<StarIcon className="h-3 w-3" />
								{t('default')}
							</Badge>
						)}
					</div>
					{caaAuthority && (
						<div className="flex items-start gap-1 text-xs text-destructive">
							<AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
							<span>
								{t('caaBlocked')}{' '}
								<code className="font-mono whitespace-nowrap">
									CAA 0 issue &quot;{caaAuthority}&quot;
								</code>
							</span>
						</div>
					)}
					{otherValidationErrors.length > 0 && (
						<div className="flex items-center gap-1 text-xs text-destructive">
							<AlertCircle className="h-3 w-3" />
							<span>{otherValidationErrors.join(', ')}</span>
						</div>
					)}
				</div>
			</ResizableTableCell>
			<ResizableTableCell column="dnsStatus">
				{isDisabled ? (
					<span className="text-xs text-muted-foreground">—</span>
				) : (
					<div className="flex items-center gap-1">
						<StatusIcon className={cn('h-4 w-4 shrink-0', statusInfo.color)} />
						<span className="truncate text-xs">
							{statusInfo.label === 'dnsPartial' && 'count' in statusInfo
								? t('verificationStatus.dnsPartial', { count: statusInfo.count! })
								: t(`verificationStatus.${statusInfo.label}`)}
						</span>
					</div>
				)}
			</ResizableTableCell>
			<ResizableTableCell column="status">
				{isDisabled ? (
					<Badge variant="secondary" className="text-muted-foreground">
						{t('badge.disabled')}
					</Badge>
				) : (
					<Badge variant={isFullyVerified ? 'blue' : 'secondary'}>
						{statusInfo.badge === 'dnsPartial' && 'count' in statusInfo
							? t('badge.dnsPartial', { count: statusInfo.count! })
							: t(`badge.${statusInfo.badge}`)}
					</Badge>
				)}
			</ResizableTableCell>
			<ResizableTableCell column="createdAt" className="text-muted-foreground">
				{formattedDate}
			</ResizableTableCell>
			<TableCell className="px-2 sticky right-0 sticky-action-cell">
				{/* A disabled domain still needs its menu: deleting it is the one way out of an
				    over-limit state, and hiding the menu left the row with no action at all. */}
				<CustomDomainListItemActions
					domain={domain}
					isDisabled={isDisabled}
					isDeleting={isDeleting}
					isVerifying={isVerifying}
					isSettingDefault={isSettingDefault}
					onDelete={handleDelete}
					onVerify={handleVerify}
					onSetDefault={handleSetDefault}
					autoShowInstructions={shouldAutoShowInstructions}
					onInstructionsShown={clearShowInstructionsParam}
				/>
			</TableCell>
		</TableRow>
	);
}
