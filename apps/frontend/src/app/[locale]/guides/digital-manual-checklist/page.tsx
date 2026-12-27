import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { XMarkIcon } from '@heroicons/react/24/outline';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Container from '@/components/ui/container';
import { SUPPORTED_LANGUAGES } from '@/i18n/routing';
import type { DefaultPageParams } from '@/types/page';
import { ProductFaqSection } from '@/components/products/ProductFaqSection';
import { FaqJsonLd } from '@/components/seo/FaqJsonLd';
import { BreadcrumbJsonLd, marketingMetadata } from '@/components/marketing/seo';
import { Check, SectionHead, cardClass } from '@/components/marketing/SectionHead';
import { GUIDE_PATHS, GuideCards, GuideClosing, GuideHero } from '@/components/guides/GuideParts';
import { PrintButton } from '@/components/guides/PrintButton';

const NAMESPACE = 'guides.checklist';
const FAQ_COUNT = 4;

/** Items per group with the article and paragraph they come from; none means it is our advice. */
const GROUPS = [
	{
		key: 'before',
		items: [
			['applies', '54'],
			['private', '10.7'],
			['countries', '10.7'],
		],
	},
	{
		key: 'content',
		items: [
			['model', '10.7'],
			['declaration', '10.8'],
			['versions', null],
		],
	},
	{
		key: 'access',
		items: [
			['plate', '10.7'],
			['download', '10.7'],
			['test', null],
		],
	},
	{
		key: 'duration',
		items: [
			['paper', '10.7'],
			['online', '10.7'],
			['provider', null],
		],
	},
] as const;

export async function generateMetadata({ params }: DefaultPageParams): Promise<Metadata> {
	const { locale } = await params;
	if (!SUPPORTED_LANGUAGES.includes(locale)) return {};
	const t = await getTranslations({ locale, namespace: NAMESPACE });
	return marketingMetadata(locale, GUIDE_PATHS.checklist, {
		title: t('metaTitle'),
		description: t('metaDescription'),
	});
}

export default async function Page({ params }: DefaultPageParams) {
	const { locale } = await params;
	if (!SUPPORTED_LANGUAGES.includes(locale)) notFound();
	const t = await getTranslations({ locale, namespace: NAMESPACE });

	const faqItems = Array.from({ length: FAQ_COUNT }, (_, i) => ({
		question: t(`faq.q${i + 1}`),
		answer: t(`faq.a${i + 1}`),
	}));
	const reference = (source: string | null) => {
		if (!source) return t('tip');
		const [article, paragraph] = source.split('.');
		return paragraph
			? t('paragraph', { article: article!, paragraph })
			: t('article', { article: article! });
	};

	return (
		<>
			<Header />
			<FaqJsonLd items={faqItems} />
			<BreadcrumbJsonLd
				locale={locale}
				items={[{ name: t('breadcrumb'), path: GUIDE_PATHS.checklist }]}
			/>
			<article className="text-slate-900">
				<Container>
					<GuideHero eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')}>
						<PrintButton label={t('print')} />
					</GuideHero>

					<div className="grid grid-cols-1 gap-5 px-4 sm:px-6 lg:grid-cols-2">
						{GROUPS.map((group) => (
							<section
								key={group.key}
								className={`${cardClass} flex flex-col gap-5 p-6 sm:p-8 print:break-inside-avoid print:p-0 print:shadow-none`}
							>
								<h2 className="text-2xl font-bold tracking-tight">{t(`${group.key}.title`)}</h2>
								<ul className="flex flex-col gap-5">
									{group.items.map(([item, source]) => (
										<li key={item}>
											<label className="flex cursor-pointer gap-3.5">
												<input
													type="checkbox"
													className="mt-0.5 size-5 shrink-0 cursor-pointer accent-teal-600"
												/>
												<span className="flex flex-col gap-1">
													<span className="font-semibold">{t(`${group.key}.${item}.title`)}</span>
													<span className="text-[15px] leading-relaxed text-slate-600">
														{t(`${group.key}.${item}.text`)}
													</span>
													<span className="font-mono text-xs text-slate-500">
														{reference(source)}
													</span>
												</span>
											</label>
										</li>
									))}
								</ul>
							</section>
						))}
					</div>

					<section className="px-4 pt-24 sm:px-6 print:hidden">
						<SectionHead title={t('us.title')} />
						<div className="grid grid-cols-1 gap-5 md:grid-cols-2">
							<div className={`${cardClass} flex flex-col gap-4 p-7`}>
								<h3 className="text-xl font-bold tracking-tight">{t('us.doesTitle')}</h3>
								<ul className="flex flex-col gap-3 text-[15px] leading-relaxed text-slate-600">
									{[1, 2, 3, 4].map((n) => (
										<li key={n} className="flex gap-2.5">
											<Check className="mt-1 text-teal-600" />
											{t(`us.does${n}`)}
										</li>
									))}
								</ul>
							</div>
							<div className={`${cardClass} flex flex-col gap-4 p-7`}>
								<h3 className="text-xl font-bold tracking-tight">{t('us.notTitle')}</h3>
								<ul className="flex flex-col gap-3 text-[15px] leading-relaxed text-slate-600">
									{[1, 2, 3].map((n) => (
										<li key={n} className="flex gap-2.5">
											<XMarkIcon
												className="mt-1 size-4 shrink-0 text-amber-700"
												aria-hidden="true"
											/>
											{t(`us.not${n}`)}
										</li>
									))}
								</ul>
							</div>
						</div>
					</section>

					<GuideCards guides={['plate']} />
				</Container>

				<div className="print:hidden">
					<ProductFaqSection title={t('faq.title')} items={faqItems} />
				</div>

				<Container>
					<GuideClosing sources={['regulation', 'dguv']} />
				</Container>
			</article>
			<Footer />
		</>
	);
}
