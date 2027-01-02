const STORAGE_KEY = 'qrcodly:ad-click';

/** Query parameters Google Ads appends to the landing URL of an ad, in the order Google prefers. */
const CLICK_ID_TYPES = ['gclid', 'gbraid', 'wbraid'] as const;

const CLICK_ID_PATTERN = /^[A-Za-z0-9_-]{10,400}$/;

/** Google attributes a purchase to a click for 90 days at most. */
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export type AdClick = { type: (typeof CLICK_ID_TYPES)[number]; id: string };

type StoredAdClick = AdClick & { storedAt: number };

type AdClickStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The Google Ads click ID in the query string of a landing URL, if it carries a well-formed one. */
export function readAdClick(search: string): AdClick | null {
	const params = new URLSearchParams(search);
	for (const type of CLICK_ID_TYPES) {
		const id = params.get(type);
		if (id && CLICK_ID_PATTERN.test(id)) return { type, id };
	}
	return null;
}

/** Keeps the ad click of a landing URL, so a later Pro checkout in this browser can name it. */
export function rememberAdClick(search: string, storage: AdClickStorage, now = Date.now()): void {
	const adClick = readAdClick(search);
	if (!adClick) return;
	const stored: StoredAdClick = { ...adClick, storedAt: now };
	storage.setItem(STORAGE_KEY, JSON.stringify(stored));
}

/** The remembered ad click, for as long as Google can still attribute a purchase to it. */
export function getRememberedAdClick(storage: AdClickStorage, now = Date.now()): AdClick | null {
	try {
		const stored = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null') as StoredAdClick | null;
		if (!stored) return null;
		if (now - stored.storedAt > MAX_AGE_MS) {
			storage.removeItem(STORAGE_KEY);
			return null;
		}
		return { type: stored.type, id: stored.id };
	} catch {
		return null;
	}
}

/**
 * What Clerk stores on a new account (unsafeMetadata). `locale` is the default newsletter
 * language when the subscriber is created (only "de" counts, else English); `adClick` is the ad
 * click the visitor arrived with, which the backend reports to Google Ads as a sign-up.
 */
export type SignUpMetadata = { locale: string; adClick?: AdClick };

export function signUpMetadata(
	locale: string,
	storage: AdClickStorage,
	now = Date.now(),
): SignUpMetadata {
	const adClick = getRememberedAdClick(storage, now);
	return adClick ? { locale, adClick } : { locale };
}
