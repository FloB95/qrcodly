import { describe, expect, it } from 'vitest';
import { getRememberedAdClick, readAdClick, rememberAdClick, signUpMetadata } from './ad-click';

const GCLID = 'Cj0KCQiA_example-gclid_1234567890';
const DAY_MS = 24 * 60 * 60 * 1000;

function memoryStorage() {
	const items = new Map<string, string>();
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key),
	};
}

describe('readAdClick', () => {
	it.each([
		[`?gclid=${GCLID}`, { type: 'gclid', id: GCLID }],
		[`?utm_source=google&gbraid=${GCLID}`, { type: 'gbraid', id: GCLID }],
		[`?wbraid=${GCLID}`, { type: 'wbraid', id: GCLID }],
		[`?wbraid=other-click-id&gclid=${GCLID}`, { type: 'gclid', id: GCLID }],
	])('%j -> %j', (search, expected) => {
		expect(readAdClick(search)).toEqual(expected);
	});

	it.each([
		'',
		'?utm_source=google',
		'?gclid=',
		'?gclid=short',
		'?gclid=<script>alert(1)</script>',
	])('finds no ad click in %j', (search) => {
		expect(readAdClick(search)).toBeNull();
	});
});

describe('remembered ad click', () => {
	it('is returned after a landing with a click ID', () => {
		const storage = memoryStorage();
		rememberAdClick(`?gclid=${GCLID}`, storage);

		expect(getRememberedAdClick(storage)).toEqual({ type: 'gclid', id: GCLID });
	});

	it('survives a later page without a click ID', () => {
		const storage = memoryStorage();
		rememberAdClick(`?gclid=${GCLID}`, storage);
		rememberAdClick('?page=2', storage);

		expect(getRememberedAdClick(storage)).toEqual({ type: 'gclid', id: GCLID });
	});

	it('is replaced by a newer ad click', () => {
		const storage = memoryStorage();
		rememberAdClick(`?gclid=${GCLID}`, storage);
		rememberAdClick('?gclid=a-newer-click-id', storage);

		expect(getRememberedAdClick(storage)).toEqual({ type: 'gclid', id: 'a-newer-click-id' });
	});

	it('is forgotten after 90 days', () => {
		const storage = memoryStorage();
		rememberAdClick(`?gclid=${GCLID}`, storage, 0);

		expect(getRememberedAdClick(storage, 90 * DAY_MS)).toEqual({ type: 'gclid', id: GCLID });
		expect(getRememberedAdClick(storage, 90 * DAY_MS + 1)).toBeNull();
		expect(storage.items.size).toBe(0);
	});

	it('is absent when nothing or something unreadable is stored', () => {
		const storage = memoryStorage();
		expect(getRememberedAdClick(storage)).toBeNull();

		storage.setItem('qrcodly:ad-click', '{not json');
		expect(getRememberedAdClick(storage)).toBeNull();
	});
});

describe('signUpMetadata', () => {
	it('carries the language and the remembered ad click', () => {
		const storage = memoryStorage();
		rememberAdClick(`?gclid=${GCLID}`, storage);

		expect(signUpMetadata('de', storage)).toEqual({
			locale: 'de',
			adClick: { type: 'gclid', id: GCLID },
		});
	});

	it('carries only the language without an ad click', () => {
		expect(signUpMetadata('de', memoryStorage())).toEqual({ locale: 'de' });
	});

	it('leaves out an ad click that is older than 90 days', () => {
		const storage = memoryStorage();
		rememberAdClick(`?gclid=${GCLID}`, storage, 0);

		expect(signUpMetadata('de', storage, 90 * DAY_MS + 1)).toEqual({ locale: 'de' });
	});
});
