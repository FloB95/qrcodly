import { getTranslations } from 'next-intl/server';
import { CubeIcon } from '@heroicons/react/24/outline';
import { Link } from '@/i18n/navigation';

/** Teaser for manufacturers that links to the digital manual page. */
export async function DigitalManualBanner({ locale }: { locale: string }) {
	const t = await getTranslations({ locale, namespace: 'productsHostedPdf.manual' });

	return (
		<Link
			href="/products/hosted-pages/digital-manual"
			className="flex flex-wrap items-center justify-between gap-6 rounded-[24px] bg-gradient-to-r from-gray-900 to-gray-800 px-6 py-8 sm:px-8 text-white transition hover:brightness-110"
		>
			<span className="flex max-w-2xl items-start gap-4">
				<span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
					<CubeIcon className="size-6 text-amber-400" aria-hidden="true" />
				</span>
				<span className="flex min-w-0 flex-col gap-1.5">
					<span className="font-mono text-xs tracking-[0.14em] text-amber-400 uppercase">
						{t('label')}
					</span>
					<span className="text-2xl font-bold tracking-tight hyphens-auto [overflow-wrap:anywhere]">
						{t('title')}
					</span>
					<span className="text-[15px] text-slate-300">{t('text')}</span>
				</span>
			</span>
			<span className="rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-900">
				{t('cta')} →
			</span>
		</Link>
	);
}
