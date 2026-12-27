import { ProductCtaSection } from '@/components/products/ProductCtaSection';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import { DigitalManualBanner } from '@/components/products/hosted-pages/DigitalManualBanner';
import { PricingCard } from '@/components/plans/PricingCard';
import Container from '@/components/ui/container';
import { Heading } from '@/components/ui/heading';
import { SUPPORTED_LANGUAGES } from '@/i18n/routing';
import { PRO_PRICES } from '@/lib/plan.config';
import { marketingMetadata } from '@/components/marketing/seo';
import type { DefaultPageParams } from '@/types/page';
import { auth } from '@clerk/nextjs/server';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata({ params }: DefaultPageParams): Promise<Metadata> {
	const { locale } = await params;
	if (!SUPPORTED_LANGUAGES.includes(locale)) {
		return {};
	}
	const t = await getTranslations({ locale, namespace: 'plans' });
	return marketingMetadata(locale, 'plans', {
		title: t('metaTitle'),
		description: t('metaDescription'),
	});
}

export default async function Page({ params }: DefaultPageParams) {
	const { locale } = await params;
	const t = await getTranslations('plans');
	const tHome = await getTranslations({ locale, namespace: 'home' });
	const { isAuthenticated } = await auth();

	const plans = [
		{
			slug: 'free' as const,
			priceMonthly: '0',
			priceAnnual: undefined,
		},
		{
			slug: 'pro' as const,
			priceMonthly: PRO_PRICES.monthly,
			priceAnnual: PRO_PRICES.annual,
		},
	];

	return (
		<>
			<Header />

			<Container className="pt-16 sm:pt-20 pb-10 sm:pb-24">
				<div className="text-center">
					<Heading as="h1" size="hero" className="mt-14 text-center max-w-2xl mx-auto">
						{t('title')}
					</Heading>
					<p className="mx-auto mt-6 max-w-2xl text-lg sm:text-xl text-slate-700">
						{t('subtitle')}
					</p>
				</div>

				<div className="mx-auto mt-16 grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
					{plans.map((plan) => (
						<PricingCard
							key={plan.slug}
							planId={plan.slug}
							priceMonthly={plan.priceMonthly}
							priceAnnual={plan.priceAnnual}
							locale={locale}
							isAuthenticated={isAuthenticated}
						/>
					))}
				</div>
			</Container>

			<section className="pb-10 sm:pb-16">
				<Container>
					<div className="sm:px-6 lg:px-8">
						<DigitalManualBanner locale={locale} />
					</div>
				</Container>
			</section>

			<ProductCtaSection
				title={tHome('cta.title')}
				subtitle={tHome('cta.subtitle')}
				ctaLabel={tHome('cta.button')}
				ctaHref="/#generator"
			/>

			<Footer />
		</>
	);
}
