'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from '@/components/ui/form';
import { toast } from '@/components/ui/use-toast';
import { useCreateShortUrlMutation } from '@/lib/api/url-shortener';
import { useCustomDomainLookup, useDefaultCustomDomainQuery } from '@/lib/api/custom-domain';
import { DomainSelector } from '@/components/qr-generator/content/DomainSelector';
import posthog from 'posthog-js';
import * as Sentry from '@sentry/nextjs';
import type { ApiError } from '@/lib/api/ApiError';
import { ShortUrlAliasErrorCode, type TShortUrlWithCustomDomainResponseDto } from '@shared/schemas';
import { AliasField } from './alias/AliasField';
import { aliasErrorMessage } from './alias/ShortUrlAliasDialog';
import { AliasInputStatus, canSaveAlias } from './alias/alias-input-status';
import { useAliasInput } from './alias/use-alias-input';

const createShortUrlSchema = z.object({
	name: z.string().max(255).optional(),
	destinationUrl: z.httpUrl(),
	customDomainId: z.string().nullable(),
});

type CreateShortUrlFormValues = z.infer<typeof createShortUrlSchema>;

type CreateShortUrlFormProps = {
	defaultDestinationUrl?: string;
	onCreated: (shortUrl: TShortUrlWithCustomDomainResponseDto) => void;
};

/** Form for a new short URL, shared by the dashboard dialog and the browser extension. */
export function CreateShortUrlForm({
	defaultDestinationUrl = '',
	onCreated,
}: CreateShortUrlFormProps) {
	const t = useTranslations('shortUrl');
	const tAlias = useTranslations('shortUrl.alias');
	const createMutation = useCreateShortUrlMutation();
	const { data: defaultDomain } = useDefaultCustomDomainQuery();

	const form = useForm<CreateShortUrlFormValues>({
		resolver: zodResolver(createShortUrlSchema),
		defaultValues: {
			name: '',
			destinationUrl: defaultDestinationUrl,
			customDomainId: null,
		},
	});

	// an alias only exists on a custom domain, so the field follows the chosen domain
	const customDomainId = form.watch('customDomainId');
	const { domain: customDomain } = useCustomDomainLookup(customDomainId);
	const alias = useAliasInput({ customDomainId });
	const hasAlias = !!customDomain && alias.status !== AliasInputStatus.EMPTY;

	useEffect(() => {
		if (defaultDomain?.id && !form.getValues('customDomainId')) {
			form.setValue('customDomainId', defaultDomain.id);
		}
	}, [defaultDomain, form]);

	const onSubmit = async (data: CreateShortUrlFormValues) => {
		try {
			const created = await createMutation.mutateAsync({
				name: data.name || null,
				destinationUrl: data.destinationUrl,
				isActive: true,
				customDomainId: data.customDomainId,
				...(hasAlias && { alias: alias.value }),
			});
			posthog.capture('short-url-created', {
				destinationDomain: new URL(data.destinationUrl).hostname,
			});
			if (hasAlias) posthog.capture('short-url-alias:set', { source: 'create', isChange: false });
			onCreated(created);
		} catch (e: unknown) {
			const error = e as ApiError;
			if (error.code === 0 || error.code >= 500) {
				Sentry.captureException(error, {
					extra: {
						destinationUrl: data.destinationUrl,
						error: { code: error.code, message: error.message },
					},
				});
			}
			posthog.capture('error:short-url-created', {
				error: { code: error.code, message: error.message },
			});
			const isAliasRefused =
				error.errorCode === ShortUrlAliasErrorCode.TAKEN ||
				error.errorCode === ShortUrlAliasErrorCode.MATCHES_SHORT_CODE;
			if (isAliasRefused && customDomain) {
				toast({
					variant: 'destructive',
					title: tAlias('error.title'),
					description: aliasErrorMessage(error, tAlias, customDomain.domain),
				});
				return;
			}
			const isMaliciousUrl = error.errorCode === 'MALICIOUS_DESTINATION_URL';
			toast({
				variant: 'destructive',
				title: isMaliciousUrl ? t('error.maliciousDestination.title') : t('error.create.title'),
				description: isMaliciousUrl
					? t('error.maliciousDestination.message')
					: t('error.create.message'),
			});
		}
	};

	return (
		<Form {...form}>
			<form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem>
							<FormLabel>{t('create.nameLabel')}</FormLabel>
							<FormControl>
								<Input placeholder={t('create.namePlaceholder')} {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="destinationUrl"
					render={({ field }) => (
						<FormItem>
							<FormLabel>{t('create.destinationLabel')}</FormLabel>
							<FormControl>
								<Input placeholder={t('create.destinationPlaceholder')} {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="customDomainId"
					render={({ field }) => <DomainSelector value={field.value} onChange={field.onChange} />}
				/>
				{customDomain && (
					<>
						<AliasField
							label={`${tAlias('label')} ${tAlias('optional')}`}
							domain={customDomain.domain}
							value={alias.value}
							onChange={alias.setValue}
							status={alias.status}
						/>
						<p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
							{tAlias('createNote')}
						</p>
					</>
				)}
				<div className="flex justify-end">
					<Button
						type="submit"
						disabled={createMutation.isPending || (hasAlias && !canSaveAlias(alias.status))}
						isLoading={createMutation.isPending}
					>
						{t('create.submitBtn')}
					</Button>
				</div>
			</form>
		</Form>
	);
}
