import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { CheckCircleIcon } from '@heroicons/react/24/solid';
import { QrCodeDefaults } from '@shared/schemas';
import { SUPPORTED_LANGUAGES } from '@/i18n/routing';
import type { SupportedLanguages } from '@/i18n/routing';
import { QrcodlyLogo } from '@/components/QrcodlyLogo';
import { DashboardScene, type DashboardView } from '@/components/marketing/DashboardScene';
import { BrandQr } from '@/components/products/mockups/BrandQr';
import { AnalyticsSummaryCards } from '@/components/qr-code-detail/analytics/AnalyticsSummaryCards';
import { AnalyticsTimeChart } from '@/components/qr-code-detail/analytics/AnalyticsTimeChart';
import { AnalyticsDeviceChart } from '@/components/qr-code-detail/analytics/AnalyticsDeviceChart';
import { TemplatePhone } from '@/components/products/hosted-pages/TemplatePhone';
import { TypePlate } from '@/components/products/hosted-pages/DigitalManualVisuals';
import { QrCodeGeneratorStoreProvider } from '@/components/provider/QrCodeConfigStoreProvider';
import { QRcodeGenerator } from '@/components/qr-generator/QRcodeGenerator';

/**
 * Marketing images (social preview + listing screenshots), rendered from the site's own components.
 * Development only: `scripts/render-media.mjs` screenshots `#media` for every locale.
 */
const OG = { width: 1200, height: 630 };
const SHOT = { width: 1600, height: 1000 };
const DASHBOARD_ASSETS: Record<string, DashboardView> = {
	dashboard: 'qrCodes',
	'short-links': 'shortUrls',
	templates: 'templates',
};
const ASSETS = [
	'og',
	'dashboard',
	'generator',
	'short-links',
	'analytics',
	'digital-manual',
	'templates',
];

type Params = { params: Promise<{ locale: SupportedLanguages; asset: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

function Frame({
	width,
	height,
	children,
}: {
	width: number;
	height: number;
	children: ReactNode;
}) {
	return (
		<div
			id="media"
			style={{ width, height }}
			className="relative shrink-0 overflow-hidden bg-linear-to-br from-zinc-100 to-[#fddfbc] text-slate-900"
		>
			{children}
		</div>
	);
}

/** Fixed-width content scaled down, so the dashboard keeps its real proportions. */
function Scaled({ width, scale, children }: { width: number; scale: number; children: ReactNode }) {
	return (
		<div style={{ width, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
			{children}
		</div>
	);
}

function Shot({
	title,
	subtitle,
	children,
}: {
	title: string;
	subtitle?: string;
	children: ReactNode;
}) {
	return (
		<Frame {...SHOT}>
			<div className="absolute top-[72px] left-24 max-w-[1150px]">
				<QrcodlyLogo size="lg" />
				<h1 className="mt-10 text-[60px] leading-[1.04] font-extrabold tracking-[-0.035em] text-balance">
					{title}
				</h1>
				{subtitle && (
					<p className="mt-5 max-w-[980px] text-[26px] leading-snug text-slate-600">{subtitle}</p>
				)}
			</div>
			{children}
		</Frame>
	);
}

export default async function MediaPage({ params }: Params) {
	if (process.env.NODE_ENV !== 'development') notFound();
	const { locale, asset } = await params;
	if (!SUPPORTED_LANGUAGES.includes(locale) || !ASSETS.includes(asset)) notFound();

	const t = await getTranslations({ locale });

	if (asset === 'og') {
		return (
			<Frame {...OG}>
				<div className="absolute top-14 left-[72px]">
					<QrcodlyLogo size="lg" />
				</div>
				<div className="absolute top-[150px] left-[72px] w-[480px]">
					<span className="inline-block rounded-full border border-stone-200 bg-white px-4 py-1.5 text-[15px] font-medium">
						{t('hero.badge')}
					</span>
					<h1 className="mt-5 text-[56px] leading-[1.02] font-extrabold tracking-[-0.04em] text-balance">
						{/* non-breaking hyphens keep "QR-кодов" together */}
						{t('hero.title').replaceAll('-', '‑')}
					</h1>
					<ul className="mt-7 space-y-2.5 text-[19px] text-slate-700">
						{(['unlimited', 'noSignup', 'noWatermark'] as const).map((key) => (
							<li key={key} className="flex items-center gap-2.5">
								<CheckCircleIcon className="size-6 shrink-0 text-slate-900" />
								{t(`hero.benefits.${key}`)}
							</li>
						))}
					</ul>
				</div>
				<div className="absolute top-[96px] left-[610px]">
					<Scaled width={1152} scale={0.8}>
						<DashboardScene view="qrCodes" />
					</Scaled>
				</div>
				<div className="absolute top-[330px] left-[548px] rounded-[30px] bg-white p-5 shadow-[0_30px_70px_-25px_rgba(15,23,42,0.6)]">
					<BrandQr className="size-[170px] text-slate-900" />
				</div>
			</Frame>
		);
	}

	if (asset in DASHBOARD_ASSETS) {
		const view = DASHBOARD_ASSETS[asset];
		const copy =
			view === 'qrCodes'
				? { title: t('home.dashboard.title'), subtitle: t('home.dashboard.subtitle') }
				: view === 'shortUrls'
					? {
							title: t('productsUrlShortener.hero.title'),
							subtitle: t('productsUrlShortener.hero.subtitle'),
						}
					: { title: t('home.dashboard.views.templates.text') };
		return (
			<Shot {...copy}>
				<div className="absolute top-[400px] left-24">
					<Scaled width={1408} scale={1}>
						<DashboardScene view={view} />
					</Scaled>
				</div>
			</Shot>
		);
	}

	if (asset === 'generator') {
		return (
			<Shot title={t('productsQrCodes.hero.title')} subtitle={t('productsQrCodes.hero.subtitle')}>
				<div className="absolute top-[400px] right-24 left-24">
					<QrCodeGeneratorStoreProvider
						initState={{
							config: {
								...QrCodeDefaults,
								dotsOptions: {
									...QrCodeDefaults.dotsOptions,
									style: { type: 'hex', value: '#0f172a' },
								},
								cornersSquareOptions: {
									...QrCodeDefaults.cornersSquareOptions,
									style: { type: 'hex', value: '#b45309' },
								},
								cornersDotOptions: {
									...QrCodeDefaults.cornersDotOptions,
									style: { type: 'hex', value: '#b45309' },
								},
							},
							content: { type: 'url', data: { url: 'https://www.qrcodly.de', isDynamic: false } },
							latestQrCode: undefined,
							lastError: undefined,
							bulkMode: { file: undefined, isBulkMode: false },
						}}
					>
						<QRcodeGenerator generatorType="QrCodeWithDownloadBtn" />
					</QrCodeGeneratorStoreProvider>
				</div>
			</Shot>
		);
	}

	if (asset === 'analytics') {
		// demo numbers for the dashboard's own analytics components
		const daily = Array.from({ length: 30 }, (_, i) => {
			const scans = Math.round(150 + 55 * Math.sin(i / 3) + 25 * Math.sin(i * 1.7) + i * 3);
			const date = new Date(Date.UTC(2026, 9, 30 + i)).toISOString().slice(0, 10);
			return { date, scans, visitors: Math.round(scans * 0.7) };
		});
		const region = new Intl.DisplayNames([locale], { type: 'region' });
		return (
			<Shot
				title={t('productsAnalytics.hero.title')}
				subtitle={t('productsAnalytics.hero.subtitle')}
			>
				<div className="absolute top-[400px] right-24 left-24 rounded-[22px] border border-stone-200 bg-white p-6 shadow-[0_40px_90px_-50px_rgba(15,23,42,0.55)]">
					<AnalyticsSummaryCards
						period={{
							range: '30d',
							pageviews: 5240,
							visitors: 3668,
							previousPageviews: 4610,
							previousVisitors: 3390,
							topCountry: { label: region.of('DE') ?? 'DE', share: 42 },
							topDevice: { label: 'Mobile', share: 64 },
						}}
						totalScans={12480}
						totalVisitors={8736}
					/>
					<div className="grid grid-cols-[1.7fr_1fr] gap-5">
						<AnalyticsTimeChart data={daily} locale={locale} />
						<AnalyticsDeviceChart
							data={[
								{ label: 'Mobile', count: 7990 },
								{ label: 'Desktop', count: 3620 },
								{ label: 'Tablet', count: 870 },
							]}
						/>
					</div>
				</div>
			</Shot>
		);
	}

	// digital-manual
	return (
		<Shot
			title={t('productsDigitalManual.hero.title')}
			subtitle={t('productsDigitalManual.hero.subtitle')}
		>
			<div className="absolute top-[560px] left-[150px]">
				<TypePlate
					className="w-[520px] -rotate-[4deg]"
					model="BS-400/2"
					manufacturer="MUSTER MASCHINENBAU"
				/>
			</div>
			<svg
				width="420"
				height="170"
				viewBox="0 0 420 170"
				className="absolute top-[500px] left-[690px]"
				aria-hidden="true"
			>
				<path
					d="M8 150 C 140 150, 270 90, 400 22"
					fill="none"
					stroke="#0f172a"
					strokeWidth="2.5"
					strokeDasharray="7 8"
				/>
				<path d="M384 14 L402 21 L394 38" fill="none" stroke="#0f172a" strokeWidth="2.5" />
			</svg>
			<TemplatePhone
				locale={locale}
				template="machineManual"
				scale={0.82}
				className="absolute top-[360px] right-[120px] h-[760px] w-[370px]"
			/>
		</Shot>
	);
}
