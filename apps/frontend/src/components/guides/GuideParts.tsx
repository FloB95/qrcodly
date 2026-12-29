import type { ReactNode } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { QrcodlyLogo } from '@/components/QrcodlyLogo';
import { Link } from '@/i18n/navigation';
import { cardClass, Eyebrow, SectionHead } from '@/components/marketing/SectionHead';

export const GUIDE_PATHS = {
	checklist: 'guides/digital-manual-checklist',
	plate: 'guides/type-plate-qr-code',
} as const;

export type GuideKey = keyof typeof GUIDE_PATHS;

/** Day on which the facts of the guides were last checked against their sources. */
const CHECKED_ON = new Date('2026-12-27T12:00:00Z');

const SOURCES = {
	regulation: 'https://eur-lex.europa.eu/eli/reg/2023/1230/oj',
	dguv: 'https://www.dguv.de/dguv-test/aktuelles/2024/2024_details_634838.jsp',
	densoMargin: 'https://www.qrcode.com/en/howto/code.html',
	densoErrorCorrection: 'https://www.qrcode.com/en/about/error_correction.html',
} as const;

export function GuideHero({
	eyebrow,
	title,
	subtitle,
	children,
}: {
	eyebrow: string;
	title: string;
	subtitle: string;
	children?: ReactNode;
}) {
	return (
		<div className="flex max-w-3xl flex-col gap-5 px-4 pt-14 pb-12 sm:px-6 sm:pt-20 print:pt-0">
			<div className="hidden items-center justify-between border-b border-slate-200 pb-5 print:flex">
				<QrcodlyLogo />
				<span className="text-sm text-slate-600">www.qrcodly.de</span>
			</div>
			<Eyebrow>{eyebrow}</Eyebrow>
			<h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.03em] text-balance hyphens-auto sm:text-5xl">
				{title}
			</h1>
			<p className="text-lg leading-relaxed text-slate-600">{subtitle}</p>
			{children}
		</div>
	);
}

/** Links to the given guides, as cards. */
export async function GuideCards({ guides }: { guides: GuideKey[] }) {
	const t = await getTranslations({ locale: await getLocale(), namespace: 'guides.common' });
	return (
		<section className="px-4 pt-24 sm:px-6 print:hidden">
			<SectionHead title={t('moreTitle')} />
			<ul className="grid grid-cols-1 gap-5 md:grid-cols-2">
				{guides.map((guide) => (
					<li key={guide}>
						<Link
							href={`/${GUIDE_PATHS[guide]}`}
							className={`${cardClass} group flex h-full flex-col gap-3 p-7 transition hover:-translate-y-0.5`}
						>
							<h3 className="text-xl font-bold tracking-tight">{t(`${guide}.title`)}</h3>
							<p className="text-[15px] leading-relaxed text-slate-600">{t(`${guide}.text`)}</p>
							<ArrowRightIcon
								className="mt-auto size-5 transition group-hover:translate-x-0.5"
								aria-hidden="true"
							/>
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}

/** Call to action, sources and the note that this is no legal advice. */
export async function GuideClosing({ sources }: { sources: Array<keyof typeof SOURCES> }) {
	const locale = await getLocale();
	const t = await getTranslations({ locale, namespace: 'guides.common' });
	return (
		<>
			<section className="px-4 pt-24 sm:px-6 print:hidden">
				<div className="flex flex-wrap items-center justify-between gap-8 rounded-[32px] bg-slate-900 px-8 py-12 text-white sm:px-12">
					<div className="flex max-w-xl flex-col gap-3">
						<h2 className="text-3xl font-extrabold tracking-tight">{t('ctaTitle')}</h2>
						<p className="text-[17px] leading-relaxed text-slate-300">{t('ctaText')}</p>
					</div>
					<Link
						href="/products/hosted-pages/digital-manual"
						className="rounded-2xl bg-amber-400 px-7 py-4 text-[17px] font-bold text-slate-900 transition hover:bg-amber-300"
					>
						{t('ctaButton')}
					</Link>
				</div>
			</section>
			<section className="flex flex-col gap-2 px-4 pt-14 pb-24 text-sm text-slate-600 sm:px-6">
				<h2 className="font-semibold text-slate-900">{t('sourcesTitle')}</h2>
				<ul className="flex list-disc flex-col gap-1 pl-5">
					{sources.map((source) => (
						<li key={source}>
							<a href={SOURCES[source]} target="_blank" rel="noopener" className="underline">
								{t(`sources.${source}`)}
							</a>
						</li>
					))}
				</ul>
				<p>
					{t('note', {
						date: CHECKED_ON.toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' }),
					})}
				</p>
			</section>
		</>
	);
}
