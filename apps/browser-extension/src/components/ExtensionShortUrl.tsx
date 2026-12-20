import { useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';
import { CheckIcon, ClipboardIcon } from '@heroicons/react/24/outline';
import type { TShortUrlWithCustomDomainResponseDto } from '@shared/schemas';
import { CreateShortUrlForm } from '@/components/dashboard/shortUrl/CreateShortUrlForm';
import { Button } from '@/components/ui/button';
import { TableLoader } from '@/components/ui/table-loader';
import { toast } from '@/components/ui/use-toast';
import { createLinkFromShortUrl } from '@/lib/utils';

const FRONTEND_URL = import.meta.env.VITE_FRONTEND_URL ?? 'https://www.qrcodly.de';

/** Shortens the page of the active tab and shows the short link right away, ready to copy. */
export function ExtensionShortUrl() {
	const t = useTranslations('productsUrlShortener.hero');
	const tGeneral = useTranslations('general');
	const [tabUrl, setTabUrl] = useState<string | null>(null);
	const [created, setCreated] = useState<TShortUrlWithCustomDomainResponseDto | null>(null);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
			const url = tabs[0]?.url ?? '';
			setTabUrl(/^https?:\/\//.test(url) ? url : '');
		});
	}, []);

	if (tabUrl === null) {
		return (
			<div className="relative min-h-[300px]">
				<TableLoader />
			</div>
		);
	}

	if (!created) {
		return <CreateShortUrlForm defaultDestinationUrl={tabUrl} onCreated={setCreated} />;
	}

	const link = createLinkFromShortUrl(created, { alias: true });

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(link);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			toast({ variant: 'destructive', description: tGeneral('copyFailed') });
		}
	};

	return (
		<div className="space-y-4">
			<p className="text-sm text-muted-foreground">{t('successMessage')}</p>
			<div className="flex items-center gap-2 rounded-lg border p-3">
				<a
					href={link}
					target="_blank"
					rel="noopener noreferrer"
					className="min-w-0 flex-1 truncate font-semibold hover:underline"
				>
					{createLinkFromShortUrl(created, { alias: true, short: true })}
				</a>
				<Button onClick={copy} size="sm" className="shrink-0 gap-2">
					{copied ? <CheckIcon className="size-4" /> : <ClipboardIcon className="size-4" />}
					{copied ? t('copiedBtn') : t('copyBtn')}
				</Button>
			</div>
			<div className="flex items-center justify-between gap-2">
				<Button variant="ghost" size="sm" onClick={() => setCreated(null)}>
					{t('createAnother')}
				</Button>
				<Button
					variant="outline"
					size="sm"
					onClick={() => chrome.tabs.create({ url: `${FRONTEND_URL}/dashboard/short-urls` })}
				>
					{tGeneral('toCollection')}
				</Button>
			</div>
		</div>
	);
}
