import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Container from '@/components/ui/container';
import { SUPPORTED_LANGUAGES } from '@/i18n/routing';
import type { DefaultPageParams } from '@/types/page';
import { ProductFaqSection } from '@/components/products/ProductFaqSection';
import { ProductTipGrid } from '@/components/products/ProductTipGrid';
import { TypePlate } from '@/components/products/hosted-pages/DigitalManualVisuals';
import { FaqJsonLd } from '@/components/seo/FaqJsonLd';
import { BreadcrumbJsonLd, marketingMetadata } from '@/components/marketing/seo';
import { Check, SectionHead, cardClass } from '@/components/marketing/SectionHead';
import { GUIDE_PATHS, GuideCards, GuideClosing, GuideHero } from '@/components/guides/GuideParts';

const NAMESPACE = 'guides.plate';
const FAQ_COUNT = 3;
const MUST_COUNT = 6;
const STEP_COUNT = 5;

/** Longest address (in bytes) and modules per side of QR versions 2 to 6 at error correction Q. */
const QR_VERSIONS = [
	{ maxLength: 20, modules: 25 },
	{ maxLength: 32, modules: 29 },
	{ maxLength: 46, modules: 33 },
	{ maxLength: 60, modules: 37 },
	{ maxLength: 74, modules: 41 },
];
/** Clear space the code needs on each side, in modules */
const QUIET_ZONE = 4;
const MODULE_SIZES_MM = [0.5, 0.8];

const edgeLength = (modules: number, moduleSize: number) =>
	Math.ceil((modules + 2 * QUIET_ZONE) * moduleSize);

export async function generateMetadata({ params }: DefaultPageParams): Promise<Metadata> {
	const { locale } = await params;
	if (!SUPPORTED_LANGUAGES.includes(locale)) return {};
	const t = await getTranslations({ locale, namespace: NAMESPACE });
	return marketingMetadata(locale, GUIDE_PATHS.plate, {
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
	const tips = [1, 2, 3, 4].map((n) => ({
		title: t(`tips.t${n}Title`),
		description: t(`tips.t${n}Text`),
	}));

	return (
		<>
			<Header />
			<FaqJsonLd items={faqItems} />
			<BreadcrumbJsonLd
				locale={locale}
				items={[{ name: t('breadcrumb'), path: GUIDE_PATHS.plate }]}
			/>
			<article className="text-slate-900">
				<Container>
					<GuideHero eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')} />

					<section className="grid grid-cols-1 items-center gap-12 px-4 pt-8 sm:px-6 lg:grid-cols-[1.4fr_1fr]">
						<div>
							<SectionHead title={t('must.title')} subtitle={t('must.text')} />
							<ul className="flex flex-col gap-3 text-[17px]">
								{Array.from({ length: MUST_COUNT }, (_, i) => (
									<li key={i} className="flex gap-2.5">
										<Check className="mt-1.5 text-teal-600" />
										{t(`must.m${i + 1}`)}
									</li>
								))}
							</ul>
							<p className="mt-6 text-[15px] text-slate-600">{t('must.note')}</p>
						</div>
						<TypePlate
							className="w-full max-w-[360px] justify-self-center"
							model="BS-400/2"
							manufacturer="MUSTER MASCHINENBAU"
						/>
					</section>

					<section className="px-4 pt-24 sm:px-6">
						<SectionHead title={t('size.title')} subtitle={t('size.text')} />
						<div className={`${cardClass} max-w-3xl overflow-x-auto`}>
							<table className="w-full border-collapse text-left text-[15px]">
								<thead>
									<tr>
										<th scope="col" className="px-4 py-4 font-semibold sm:px-6">
											{t('size.address')}
										</th>
										{MODULE_SIZES_MM.map((size) => (
											<th key={size} scope="col" className="px-4 py-4 font-semibold sm:px-6">
												{t('size.module', { size })}
											</th>
										))}
									</tr>
								</thead>
								<tbody>
									{QR_VERSIONS.map(({ maxLength, modules }) => (
										<tr key={maxLength} className="border-t border-slate-100">
											<th scope="row" className="px-4 py-4 font-normal sm:px-6">
												{t('size.upTo', { count: maxLength })}
											</th>
											{MODULE_SIZES_MM.map((size) => (
												<td key={size} className="px-4 py-4 tabular-nums sm:px-6">
													{edgeLength(modules, size)} × {edgeLength(modules, size)} mm
												</td>
											))}
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<p className="mt-6 max-w-3xl text-[15px] leading-relaxed text-slate-600">
							{t('size.note')}
						</p>
					</section>
				</Container>

				<ProductTipGrid title={t('tips.title')} tips={tips} />

				<Container>
					<section className="px-4 pt-12 sm:px-6">
						<SectionHead title={t('steps.title')} />
						<ol className="grid max-w-3xl grid-cols-1 gap-4">
							{Array.from({ length: STEP_COUNT }, (_, i) => (
								<li key={i} className={`${cardClass} flex gap-5 p-6`}>
									<span className="font-mono text-sm text-amber-800">{i + 1}</span>
									<div className="flex flex-col gap-1">
										<h3 className="font-bold">{t(`steps.s${i + 1}Title`)}</h3>
										<p className="text-[15px] leading-relaxed text-slate-600">
											{t(`steps.s${i + 1}Text`)}
										</p>
									</div>
								</li>
							))}
						</ol>
					</section>

					<GuideCards guides={['checklist']} />
				</Container>

				<ProductFaqSection title={t('faq.title')} items={faqItems} />

				<Container>
					<GuideClosing sources={['regulation', 'densoMargin', 'densoErrorCorrection']} />
				</Container>
			</article>
			<Footer />
		</>
	);
}
