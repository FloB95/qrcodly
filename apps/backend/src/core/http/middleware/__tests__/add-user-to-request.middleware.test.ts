import { container } from 'tsyringe';
import { type FastifyInstance } from 'fastify';
import { type User } from '@clerk/fastify';
import { getTestContext, TEST_USER_ID } from '@/tests/shared/test-context';
import { API_BASE_PATH } from '@/core/config/constants';
import { KeyCache } from '@/core/cache';
import { Logger } from '@/core/logging';
import { ClerkClient } from '@/libs/clerk';

/**
 * Custom user-ban enforcement in addUserToRequestMiddleware. The middleware
 * consults `user_ban:<userId>` in Redis first, so seeding that key lets us drive
 * the banned/not-banned paths deterministically without mutating Clerk. Without
 * that key it asks Clerk, which is stubbed here.
 */
describe('custom user-ban enforcement (middleware)', () => {
	let testServer: FastifyInstance;
	let accessToken: string;
	let cache: KeyCache;
	const banKey = `user_ban:${TEST_USER_ID}`;
	const QR_CODE_API_PATH = `${API_BASE_PATH}/qr-code`;

	beforeAll(async () => {
		const ctx = await getTestContext();
		testServer = ctx.testServer;
		accessToken = ctx.accessToken; // session token for TEST_USER_ID
		cache = container.resolve(KeyCache);
	});

	afterEach(async () => {
		await cache.del(banKey);
	});

	it('rejects a banned user with 403 ACCOUNT_BANNED', async () => {
		await cache.set(banKey, 1, 60);

		const response = await testServer.inject({
			method: 'GET',
			url: QR_CODE_API_PATH,
			headers: { Authorization: `Bearer ${accessToken}` },
		});

		expect(response.statusCode).toBe(403);
		expect(response.json()).toMatchObject({ errorCode: 'ACCOUNT_BANNED', code: 403 });
	});

	it('lets a non-banned user through (cached not-banned flag)', async () => {
		await cache.set(banKey, 0, 60);

		const response = await testServer.inject({
			method: 'GET',
			url: QR_CODE_API_PATH,
			headers: { Authorization: `Bearer ${accessToken}` },
		});

		expect(response.statusCode).toBe(200);
	});

	describe('without a cached flag', () => {
		const listQrCodes = () =>
			testServer.inject({
				method: 'GET',
				url: QR_CODE_API_PATH,
				headers: { Authorization: `Bearer ${accessToken}` },
			});

		const stubClerkUser = (privateMetadata: Record<string, unknown>) =>
			jest
				.spyOn(container.resolve(ClerkClient), 'getUser')
				.mockResolvedValue({ id: TEST_USER_ID, privateMetadata } as unknown as User);

		beforeEach(async () => {
			await cache.del(banKey);
		});

		afterEach(() => {
			jest.restoreAllMocks();
		});

		it('rejects a user Clerk marks as banned and remembers that for a minute', async () => {
			const getUser = stubClerkUser({ banned: true });
			const cacheSet = jest.spyOn(cache, 'set');

			const response = await listQrCodes();

			expect(response.statusCode).toBe(403);
			expect(response.json()).toMatchObject({ errorCode: 'ACCOUNT_BANNED', code: 403 });
			expect(getUser).toHaveBeenCalledWith(TEST_USER_ID);
			expect(cacheSet).toHaveBeenCalledWith(banKey, 1, 60);
		});

		it('lets a user without the ban flag through and remembers that for a minute', async () => {
			stubClerkUser({});
			const cacheSet = jest.spyOn(cache, 'set');

			const response = await listQrCodes();

			expect(response.statusCode).toBe(200);
			expect(cacheSet).toHaveBeenCalledWith(banKey, 0, 60);
		});

		it('only takes the boolean true as a ban', async () => {
			stubClerkUser({ banned: 'true' });

			expect((await listQrCodes()).statusCode).toBe(200);
		});

		it('asks Clerk once and answers the next request from the cache', async () => {
			const getUser = stubClerkUser({ banned: true });

			expect((await listQrCodes()).statusCode).toBe(403);
			expect((await listQrCodes()).statusCode).toBe(403);

			expect(getUser).toHaveBeenCalledTimes(1);
		});

		it('lets the user through when Clerk fails and caches nothing', async () => {
			const clerkDown = new Error('Clerk down');
			jest.spyOn(container.resolve(ClerkClient), 'getUser').mockRejectedValue(clerkDown);
			const cacheSet = jest.spyOn(cache, 'set');
			const logError = jest.spyOn(container.resolve(Logger), 'error').mockImplementation();

			const response = await listQrCodes();

			expect(response.statusCode).toBe(200);
			expect(cacheSet).not.toHaveBeenCalledWith(banKey, expect.anything(), expect.anything());
			expect(logError).toHaveBeenCalledWith('resolveUserBanStatus.failed', {
				error: clerkDown,
				userId: TEST_USER_ID,
			});
		});
	});
});
