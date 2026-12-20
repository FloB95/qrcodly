'use client';

import { useTranslations } from 'next-intl';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import {
	Empty,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
	EmptyDescription,
} from '@/components/ui/empty';
import { ApiKeyListItem } from './ApiKeyListItem';
import { useApiKeysContext } from './ApiKeyContext';
import { KeyIcon } from '@heroicons/react/24/outline';
import { ResizableTableHead, useColumnWidths } from '../column-widths';

export function ApiKeyList() {
	const t = useTranslations('settings.apiKeys');
	const { apiKeys } = useApiKeysContext();
	const columns = useColumnWidths('qrcodly:api-key-table-column-widths');

	const handleRevalidate = () => apiKeys.refetch();

	if (apiKeys.isLoading) {
		return (
			<div className="space-y-4">
				{[...Array(3)].map((_, i) => (
					<Skeleton key={i} className="h-16 w-full" />
				))}
			</div>
		);
	}

	if (apiKeys.error) {
		return (
			<Empty>
				<EmptyHeader>
					<EmptyMedia>
						<KeyIcon className="h-12 w-12 text-muted-foreground" />
					</EmptyMedia>
					<EmptyTitle>{t('errorTitle')}</EmptyTitle>
					<EmptyDescription>{apiKeys.error.message}</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	const keys = apiKeys.data?.data ?? [];

	if (keys.length === 0) {
		return (
			<Empty>
				<EmptyHeader>
					<EmptyMedia>
						<KeyIcon className="h-12 w-12 text-muted-foreground" />
					</EmptyMedia>
					<EmptyTitle>{t('emptyTitle')}</EmptyTitle>
					<EmptyDescription>{t('emptyDescription')}</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	return (
		<div className="overflow-hidden rounded-lg border">
			<Table style={columns.tableStyle}>
				<TableHeader className="bg-muted sticky top-0 z-10">
					<TableRow>
						<ResizableTableHead column="name" columns={columns} autoMaxWidth={280}>
							{t('name')}
						</ResizableTableHead>
						<ResizableTableHead column="description" columns={columns} autoMaxWidth={320}>
							{t('descriptionLabel')}
						</ResizableTableHead>
						<ResizableTableHead column="scopes" columns={columns}>
							{t('scopesLabel')}
						</ResizableTableHead>
						<ResizableTableHead column="expiresAt" columns={columns}>
							{t('expiresAt')}
						</ResizableTableHead>
						<ResizableTableHead column="lastUsedAt" columns={columns}>
							{t('lastUsedAt')}
						</ResizableTableHead>
						<ResizableTableHead column="createdAt" columns={columns}>
							{t('createdAt')}
						</ResizableTableHead>
						<TableHead className="w-[var(--col-rest,100px)] min-w-[100px] sticky right-0 bg-muted z-20 px-2">
							{t('actions')}
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{keys.map((apiKey) => (
						<ApiKeyListItem key={apiKey.id} apiKey={apiKey} handleRevalidate={handleRevalidate} />
					))}
				</TableBody>
			</Table>
		</div>
	);
}
