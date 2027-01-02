import { type User } from '@clerk/fastify';
import { contactEmail } from '../contact-email';

const user = (fields: object) => fields as unknown as User;

describe('contactEmail', () => {
	it('returns the primary address even when an older one comes first', () => {
		expect(
			contactEmail(
				user({
					primaryEmailAddress: { emailAddress: 'current@example.com' },
					emailAddresses: [
						{ emailAddress: 'replaced@example.com' },
						{ emailAddress: 'current@example.com' },
					],
				}),
			),
		).toBe('current@example.com');
	});

	it('falls back to the first address without a primary one', () => {
		expect(
			contactEmail(
				user({ primaryEmailAddress: null, emailAddresses: [{ emailAddress: 'a@example.com' }] }),
			),
		).toBe('a@example.com');
	});

	it('returns nothing for an account without an address', () => {
		expect(contactEmail(user({ primaryEmailAddress: null, emailAddresses: [] }))).toBeUndefined();
	});
});
