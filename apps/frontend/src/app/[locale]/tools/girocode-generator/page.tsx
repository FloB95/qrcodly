import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Container from '@/components/ui/container';
import { QRcodeGenerator } from '@/components/qr-generator/QRcodeGenerator';
import { QrCodeGeneratorStoreProvider } from '@/components/provider/QrCodeConfigStoreProvider';
import { ScannerHero, ScannerSteps } from '@/components/tools/qr-scanner/ScannerSections';
import { ProductTipGrid } from '@/components/products/ProductTipGrid';
import { ProductFaqSection } from '@/components/products/ProductFaqSection';
import { FaqJsonLd } from '@/components/seo/FaqJsonLd';
import { HowToJsonLd } from '@/components/seo/HowToJsonLd';
import { BreadcrumbJsonLd, marketingMetadata } from '@/components/marketing/seo';
import type { DefaultPageParams } from '@/types/page';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { SUPPORTED_LANGUAGES } from '@/i18n/routing';
import type { Metadata } from 'next';
import {
	ALL_QR_CODE_CONTENT_TYPES,
	QrCodeDefaults,
	getDefaultContentByType,
} from '@shared/schemas';

const PAGE_PATH = 'tools/girocode-generator';
const NAMESPACE = 'girocodeTool';
const FAQ_COUNT = 6;
/** Only the EPC form here; the full generator with every type lives on the home page */
const HIDDEN_CONTENT_TYPES = ALL_QR_CODE_CONTENT_TYPES.filter((type) => type !== 'epc');

export async function generateStaticParams() {
	return SUPPORTED_LANGUAGES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: DefaultPageParams): Promise<Metadata> {
	const { locale } = await params;
	if (!SUPPORTED_LANGUAGES.includes(locale)) return {};
	const t = await getTranslations({ locale, namespace: NAMESPACE });
	return marketingMetadata(locale, PAGE_PATH, {
		title: t('metaTitle'),
		description: t('metaDescription'),
	});
}

export default async function Page({ params }: DefaultPageParams) {
	const { locale } = await params;
	if (!SUPPORTED_LANGUAGES.includes(locale)) notFound();

	const t = await getTranslations({ locale, namespace: NAMESPACE });

	const steps = [1, 2, 3].map((n) => ({
		title: t(`steps.step${n}.title`),
		description: t(`steps.step${n}.description`),
	}));
	const tips = [1, 2, 3, 4].map((n) => ({
		title: t(`tips.tip${n}.title`),
		description: t(`tips.tip${n}.description`),
	}));
	const faqItems = Array.from({ length: FAQ_COUNT }, (_, i) => ({
		question: t(`faq.q${i + 1}`),
		answer: t(`faq.a${i + 1}`),
	}));

	return (
		<>
			<Header />
			<article>
				<FaqJsonLd items={faqItems} />
				<HowToJsonLd
					name={t('steps.title')}
					steps={steps.map((s) => ({ name: s.title, text: s.description }))}
				/>
				<BreadcrumbJsonLd locale={locale} items={[{ name: t('breadcrumb'), path: PAGE_PATH }]} />

				<ScannerHero
					title={t('hero.title')}
					subtitle={t('hero.subtitle')}
					trustItems={[1, 2, 3].map((n) => t(`trust.item${n}`))}
				>
					{null}
				</ScannerHero>

				<QrCodeGeneratorStoreProvider
					initState={{
						config: QrCodeDefaults,
						content: getDefaultContentByType('epc'),
						latestQrCode: undefined,
						lastError: undefined,
						bulkMode: { file: undefined, isBulkMode: false },
					}}
				>
					<Container>
						<section id="generator" aria-label={t('breadcrumb')}>
							<QRcodeGenerator
								generatorType="QrCodeWithDownloadBtn"
								hiddenContentTypes={HIDDEN_CONTENT_TYPES}
							/>
						</section>
					</Container>
				</QrCodeGeneratorStoreProvider>

				<ScannerSteps title={t('steps.title')} subtitle={t('steps.subtitle')} steps={steps} />

				<ProductTipGrid title={t('tips.title')} tips={tips} />

				<ProductFaqSection
					title={t('faq.title')}
					items={faqItems}
					viewAllLabel={t('faq.viewAll')}
				/>
			</article>
			<Footer />
		</>
	);
}
