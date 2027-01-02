import { inject, singleton } from 'tsyringe';
import { createClerkClient, type ClerkClient as ClerkSdk, type User } from '@clerk/fastify';
import { env } from '@/core/config/env';
import { Logger } from '@/core/logging';
import { trackExternal } from '@/core/metrics';
import {
	type TClerkUserInfo,
	type TClerkUserMetadataUpdate,
	type TClerkUserPage,
} from './clerk.interface';

/** Clerk returns at most this many users per page. */
const MAX_PAGE_SIZE = 500;

/**
 * The backend's only access to the Clerk Backend API: it reads users, updates their metadata and
 * hands out Clerk's API for API keys.
 *
 * `getUserInfo` looks up the contact details needed to send a user an email and fails soft: a
 * Clerk outage must not stop a subscription transition from being recorded, so a failed lookup
 * yields an empty address and the caller simply sends no mail. Every other method throws.
 */
@singleton()
export class ClerkClient {
	private readonly sdk: ClerkSdk;

	constructor(@inject(Logger) private readonly logger: Logger) {
		this.sdk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });
	}

	get apiKeys(): ClerkSdk['apiKeys'] {
		return this.sdk.apiKeys;
	}

	async getUserInfo(userId: string): Promise<TClerkUserInfo> {
		try {
			const user = await this.sdk.users.getUser(userId);
			return {
				// the primary address is the one the account owner chose to be reached at
				email: user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? '',
				firstName: user.firstName ?? undefined,
			};
		} catch (error) {
			this.logger.error('clerk.getUserInfo.failed', {
				user: { id: userId },
				error: error as Error,
			});
			return { email: '' };
		}
	}

	/** A deleted or unknown account is rejected with an error whose `status` is 404 */
	async getUser(userId: string): Promise<User> {
		return trackExternal('clerk', 'users.getUser', () => this.sdk.users.getUser(userId));
	}

	/** One page of users, oldest first; Clerk allows a `limit` of up to 500 */
	async listUsers({ limit, offset }: TClerkUserPage): Promise<User[]> {
		const page = await trackExternal('clerk', 'users.getUserList', () =>
			this.sdk.users.getUserList({ limit, offset, orderBy: '+created_at' }),
		);
		return page.data;
	}

	/** Every user created since then, oldest first */
	async listUsersCreatedSince(since: Date): Promise<User[]> {
		const users: User[] = [];
		for (let offset = 0; ; offset += MAX_PAGE_SIZE) {
			const page = await trackExternal('clerk', 'users.getUserList', () =>
				this.sdk.users.getUserList({
					createdAtAfter: since.getTime(),
					limit: MAX_PAGE_SIZE,
					offset,
					orderBy: '+created_at',
				}),
			);
			users.push(...page.data);
			if (page.data.length < MAX_PAGE_SIZE) return users;
		}
	}

	async updateUserMetadata(userId: string, metadata: TClerkUserMetadataUpdate): Promise<void> {
		await trackExternal('clerk', 'users.updateUserMetadata', () =>
			this.sdk.users.updateUserMetadata(userId, metadata),
		);
	}
}
