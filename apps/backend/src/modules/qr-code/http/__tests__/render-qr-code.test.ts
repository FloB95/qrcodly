import type { FastifyInstance } from 'fastify';
import { container } from 'tsyringe';
import { randomUUID } from 'crypto';
import { inflateSync } from 'zlib';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { QrCodeDefaults, type TRenderQrCodeDto } from '@shared/schemas';
import { QR_CODE_API_PATH, getTestContext } from './utils';
import { resetTestState, TEST_USER_PRO_ID } from '@/tests/shared/test-context';
import { KeyCache } from '@/core/cache/key-cache';
import { RenderQrCodeUseCase } from '../../useCase/render-qr-code.use-case';
import { createApiKeyRequest } from '@/modules/api-key/http/__tests__/utils';
import { ClerkApiKeysService } from '@/modules/api-key/service/clerk-api-keys.service';
import db from '@/core/db';
import userSubscription from '@/modules/billing/domain/entities/user-subscription.entity';

describe('renderQrCode', () => {
	let testServer: FastifyInstance;
	// /qr-code/render is api_key-only (third-party plugins) — auth via API key, not session token
	let apiKeySecret: string;
	let createdApiKeyId: string | null = null;
	let proSubscriptionId: string | null = null;

	beforeAll(async () => {
		await resetTestState();
		const ctx = await getTestContext();
		testServer = ctx.testServer;

		// minting an API key requires Pro — seed a Pro subscription, then flush the plan cache
		await db
			.delete(userSubscription)
			.where(eq(userSubscription.userId, TEST_USER_PRO_ID))
			.execute();
		proSubscriptionId = randomUUID();
		const now = new Date();
		const periodEnd = new Date();
		periodEnd.setDate(periodEnd.getDate() + 30);
		await db
			.insert(userSubscription)
			.values({
				id: proSubscriptionId,
				userId: TEST_USER_PRO_ID,
				stripeCustomerId: `cus_test_${randomUUID().slice(0, 8)}`,
				stripeSubscriptionId: `sub_test_${randomUUID().slice(0, 8)}`,
				stripePriceId: 'price_test_monthly',
				status: 'active',
				currentPeriodStart: now,
				currentPeriodEnd: periodEnd,
				cancelAtPeriodEnd: false,
				gracePeriodEndsAt: null,
				proFeaturesDisabledAt: null,
				cancellationNotifiedAt: null,
				cancellationReminderSentAt: null,
				pastDueNotifiedAt: null,
				createdAt: now,
				updatedAt: now,
			})
			.execute();

		await container.resolve(KeyCache).flushAllCache();

		// Clerk blocks reusing a key name+subject — clear leftovers before minting
		const clerk = container.resolve(ClerkApiKeysService);
		try {
			const existing = await clerk.apiKeys.list({
				subject: TEST_USER_PRO_ID,
				includeInvalid: true,
			});
			await Promise.allSettled(existing.data.map((k) => clerk.apiKeys.delete(k.id)));
		} catch {
			// best-effort cleanup — proceed
		}

		const createResponse = await createApiKeyRequest(
			testServer,
			{ name: `render-test-${randomUUID().slice(0, 8)}`, scopes: ['read'] },
			ctx.accessTokenPro,
		);
		expect(createResponse.statusCode).toBe(201);
		const created = JSON.parse(createResponse.payload) as { id: string; secret: string };
		createdApiKeyId = created.id;
		apiKeySecret = created.secret;
	});

	afterAll(async () => {
		const clerk = container.resolve(ClerkApiKeysService);
		if (createdApiKeyId) {
			await Promise.allSettled([clerk.apiKeys.delete(createdApiKeyId)]);
		}
		if (proSubscriptionId) {
			await db.delete(userSubscription).where(eq(userSubscription.id, proSubscriptionId)).execute();
		}
		await resetTestState();
	});

	const render = async (body: Partial<TRenderQrCodeDto>, token = apiKeySecret) =>
		testServer.inject({
			method: 'POST',
			url: `${QR_CODE_API_PATH}/render`,
			headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
			payload: {
				config: QrCodeDefaults,
				data: 'https://qrcodly.de',
				...body,
			},
		});

	/** The drawing commands of a rendered PDF without a logo. */
	const pdfDrawing = (payload: Buffer) => {
		const pdf = payload.toString('latin1');
		const start = pdf.indexOf('stream\n') + 'stream\n'.length;
		return inflateSync(payload.subarray(start, pdf.indexOf('endstream', start))).toString('latin1');
	};

	const transparentLogo = async () => {
		const png = await sharp({
			create: {
				width: 64,
				height: 64,
				channels: 4,
				background: { r: 225, g: 29, b: 72, alpha: 0.5 },
			},
		})
			.png()
			.toBuffer();
		return `data:image/png;base64,${png.toString('base64')}`;
	};

	it('returns 401 without authentication', async () => {
		const response = await testServer.inject({
			method: 'POST',
			url: `${QR_CODE_API_PATH}/render`,
			payload: { config: QrCodeDefaults, data: 'x' },
		});
		expect(response).toHaveStatusCode(401);
	});

	it('renders a PNG by default', async () => {
		const response = await render({});
		expect(response).toHaveStatusCode(200);
		expect(response.headers['content-type']).toBe('image/png');
		expect(response.headers['etag']).toMatch(/^"[a-f0-9]{16}"$/);
		const body = response.rawPayload;
		expect(body.length).toBeGreaterThan(100);
		expect(body.slice(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
	});

	it('renders SVG when format=svg', async () => {
		const response = await render({ format: 'svg' });
		expect(response).toHaveStatusCode(200);
		expect(response.headers['content-type']).toBe('image/svg+xml');
		expect(response.rawPayload.toString('utf8')).toMatch(/<svg/);
	});

	it('renders a vector PDF of the print size when format=pdf', async () => {
		const response = await render({ format: 'pdf', printSizeMm: 50 });
		expect(response).toHaveStatusCode(200);
		expect(response.headers['content-type']).toBe('application/pdf');
		const pdf = response.rawPayload.toString('latin1');
		expect(pdf.startsWith('%PDF-')).toBe(true);
		expect(pdf).toMatch(/\/MediaBox \[0 0 141\.73\d* 141\.73\d*\]/);
		expect(pdf).not.toContain('/Subtype /Image');
		expect(pdf).not.toContain('/SMask');
	});

	it('scales the whole code onto the PDF page', async () => {
		const response = await render({ format: 'pdf', printSizeMm: 50 });

		expect(pdfDrawing(response.rawPayload)).toMatch(/^0\.14173\d* 0 0 0\.14173\d* 0 0 cm$/m);
	});

	it('prints pure black in a PDF with black ink alone', async () => {
		const response = await render({ format: 'pdf' });
		const drawing = pdfDrawing(response.rawPayload);

		expect(drawing).toContain('/DeviceCMYK cs\n0 0 0 1 scn');
		expect(drawing).not.toContain('/DeviceRGB cs\n0 0 0 scn');
	});

	it('keeps every other color of a PDF as chosen', async () => {
		const response = await render({
			format: 'pdf',
			config: {
				...QrCodeDefaults,
				dotsOptions: { type: 'square', style: { type: 'rgba', value: 'rgba(255, 0, 0)' } },
			},
		});

		expect(pdfDrawing(response.rawPayload)).toContain('/DeviceRGB cs\n1 0 0 scn');
	});

	it('leaves a fully transparent background out of a PDF', async () => {
		const response = await render({
			format: 'pdf',
			config: {
				...QrCodeDefaults,
				backgroundOptions: { style: { type: 'rgba', value: 'rgba(255, 255, 255, 0)' } },
			},
		});

		expect(response.rawPayload.toString('latin1')).not.toContain('/ca 0');
		expect(pdfDrawing(response.rawPayload)).not.toContain('1 1 1 scn');
	});

	it('draws a logo on a white code into a PDF without transparency', async () => {
		const response = await render({
			format: 'pdf',
			config: { ...QrCodeDefaults, image: await transparentLogo() },
		});
		const pdf = response.rawPayload.toString('latin1');

		expect(response).toHaveStatusCode(200);
		expect(pdf).toContain('/Subtype /Image');
		expect(pdf).not.toContain('/SMask');
	});

	it('keeps the transparency of a logo in a PDF where the background shows through', async () => {
		const response = await render({
			format: 'pdf',
			config: {
				...QrCodeDefaults,
				image: await transparentLogo(),
				backgroundOptions: { style: { type: 'hex', value: '#FEF3C7' } },
			},
		});

		expect(response.rawPayload.toString('latin1')).toContain('/SMask');
	});

	it('renders WebP when format=webp', async () => {
		const response = await render({ format: 'webp' });
		expect(response).toHaveStatusCode(200);
		expect(response.headers['content-type']).toBe('image/webp');
		// WebP files start with "RIFF....WEBP"
		const head = response.rawPayload.slice(0, 4).toString('ascii');
		expect(head).toBe('RIFF');
	});

	it('renders JPEG when format=jpeg', async () => {
		const response = await render({ format: 'jpeg' });
		expect(response).toHaveStatusCode(200);
		expect(response.headers['content-type']).toBe('image/jpeg');
		// JPEG magic: FF D8 FF
		expect(response.rawPayload[0]).toBe(0xff);
		expect(response.rawPayload[1]).toBe(0xd8);
	});

	it('respects sizePx', async () => {
		const small = await render({ sizePx: 64 });
		const large = await render({ sizePx: 512 });
		expect(small.rawPayload.length).toBeLessThan(large.rawPayload.length);
	});

	it('returns 304 when If-None-Match matches the ETag', async () => {
		const first = await render({ data: 'https://etag.example' });
		expect(first).toHaveStatusCode(200);
		const etag = first.headers['etag'] as string;
		expect(etag).toBeTruthy();

		const second = await testServer.inject({
			method: 'POST',
			url: `${QR_CODE_API_PATH}/render`,
			headers: {
				Authorization: `Bearer ${apiKeySecret}`,
				'Content-Type': 'application/json',
				'If-None-Match': etag,
			},
			payload: { config: QrCodeDefaults, data: 'https://etag.example' },
		});
		expect(second).toHaveStatusCode(304);
		expect(second.rawPayload.length).toBe(0);
	});

	it('rejects invalid format', async () => {
		const response = await render({ format: 'gif' as unknown as 'png' });
		expect(response).toHaveStatusCode(400);
	});

	it('rejects empty data', async () => {
		const response = await render({ data: '' });
		expect(response).toHaveStatusCode(400);
	});

	it('rejects oversized sizePx', async () => {
		const response = await render({ sizePx: 4097 });
		expect(response).toHaveStatusCode(400);
	});

	it('rejects data beyond 4000 chars', async () => {
		const response = await render({ data: 'x'.repeat(4001) });
		expect(response).toHaveStatusCode(400);
	});

	it('writes the rendered buffer to Redis under the etag key', async () => {
		const cache = container.resolve(KeyCache);
		await cache.flushAllCache();

		const response = await render({ data: 'https://cache-write.example' });
		expect(response).toHaveStatusCode(200);
		const etag = response.headers['etag'] as string;

		const cached = await cache.getBuffer(`qr_render:${etag}`);
		expect(cached).not.toBeNull();
		expect(cached!.length).toBe(response.rawPayload.length);
	});

	it('serves the second identical request from cache without re-rendering', async () => {
		const cache = container.resolve(KeyCache);
		await cache.flushAllCache();
		// UseCase is transient — spy on the prototype so any instance is observed.
		const renderSpy = jest.spyOn(
			RenderQrCodeUseCase.prototype as unknown as {
				renderBuffer: (...args: unknown[]) => Promise<Buffer>;
			},
			'renderBuffer',
		);

		try {
			const first = await render({ data: 'https://cache-hit.example' });
			expect(first).toHaveStatusCode(200);
			expect(renderSpy).toHaveBeenCalledTimes(1);

			const second = await render({ data: 'https://cache-hit.example' });
			expect(second).toHaveStatusCode(200);
			expect(renderSpy).toHaveBeenCalledTimes(1);
			expect(second.rawPayload).toEqual(first.rawPayload);
			expect(second.headers['etag']).toBe(first.headers['etag']);
		} finally {
			renderSpy.mockRestore();
		}
	});

	it('does not invoke the use case when If-None-Match matches', async () => {
		const first = await render({ data: 'https://etag-skip.example' });
		const etag = first.headers['etag'] as string;

		const executeSpy = jest.spyOn(RenderQrCodeUseCase.prototype, 'execute');

		try {
			const second = await testServer.inject({
				method: 'POST',
				url: `${QR_CODE_API_PATH}/render`,
				headers: {
					Authorization: `Bearer ${apiKeySecret}`,
					'Content-Type': 'application/json',
					'If-None-Match': etag,
				},
				payload: { config: QrCodeDefaults, data: 'https://etag-skip.example' },
			});
			expect(second).toHaveStatusCode(304);
			expect(executeSpy).not.toHaveBeenCalled();
		} finally {
			executeSpy.mockRestore();
		}
	});

	it('produces a different etag when the config changes', async () => {
		const a = await render({ data: 'https://config-change.example' });
		const b = await render({
			data: 'https://config-change.example',
			config: {
				...QrCodeDefaults,
				dotsOptions: {
					...QrCodeDefaults.dotsOptions,
					style: { type: 'hex', value: '#ff0000' },
				},
			},
		});
		expect(a).toHaveStatusCode(200);
		expect(b).toHaveStatusCode(200);
		expect(a.headers['etag']).not.toBe(b.headers['etag']);
	});
});
