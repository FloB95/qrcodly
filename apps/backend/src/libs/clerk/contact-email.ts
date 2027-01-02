import { type User } from '@clerk/fastify';

/**
 * The address an account is reached at: its primary one, which the owner chose. An account keeps
 * the addresses it replaced, so the first one in the list can be outdated and only serves as a
 * fallback.
 */
export const contactEmail = (user: User): string | undefined =>
	user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress;
