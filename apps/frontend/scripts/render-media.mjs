// Renders the marketing images from the dev-only page /[locale]/media/[asset] into public/:
//   public/og/<locale>.jpg                   social preview, every locale
//   public/screenshots/<locale>/<asset>.jpg  product screenshots (listings, README), en + de
//
// Needs the frontend dev server running (pnpm run frontend:dev), then:
//   node apps/frontend/scripts/render-media.mjs [--only og,dashboard] [--locales en,de] [--base http://localhost:3000]
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Playwright is a dependency of the backend (golden QR tests), so borrow it from there
const { chromium } = createRequire(path.resolve(frontend, '../backend/package.json'))('playwright');

const LOCALES = ['en', 'de', 'nl', 'fr', 'it', 'es', 'pl', 'pt', 'ru'];
const SHOTS = ['dashboard', 'generator', 'short-links', 'analytics', 'digital-manual', 'templates'];

const args = process.argv.slice(2);
const arg = (name) => {
	const i = args.indexOf(name);
	return i === -1 ? undefined : args[i + 1];
};
const base = arg('--base') ?? 'http://localhost:3000';
const only = arg('--only')?.split(',');
const shotLocales = arg('--locales')?.split(',') ?? ['en', 'de'];
const wanted = (asset) => !only || only.includes(asset);

const jobs = [];
if (wanted('og')) {
	for (const locale of LOCALES) {
		jobs.push({
			locale,
			asset: 'og',
			file: path.join(frontend, 'public/og', `${locale}.jpg`),
			scale: 1,
		});
	}
}
for (const locale of shotLocales) {
	for (const asset of SHOTS.filter(wanted)) {
		const file = path.join(frontend, 'public/screenshots', locale, `${asset}.jpg`);
		jobs.push({ locale, asset, file, scale: 2 });
	}
}

const browser = await chromium.launch();
try {
	for (const job of jobs) {
		const context = await browser.newContext({
			viewport: { width: 1800, height: 1200 },
			deviceScaleFactor: job.scale,
			reducedMotion: 'reduce',
			locale: job.locale,
		});
		const page = await context.newPage();
		await page.goto(`${base}/${job.locale}/media/${job.asset}`, { waitUntil: 'networkidle' });
		// the Next.js dev indicator floats over the page
		await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
		await page.evaluate(() => document.fonts.ready);
		// counters and charts animate in
		await page.waitForTimeout(2000);
		await fs.mkdir(path.dirname(job.file), { recursive: true });
		await page.locator('#media').screenshot({ path: job.file, type: 'jpeg', quality: 88 });
		console.log('rendered', path.relative(process.cwd(), job.file));
		await context.close();
	}
} finally {
	await browser.close();
}
