import 'reflect-metadata';
import { mock, type MockProxy } from 'jest-mock-extended';
import { type Logger } from '@/core/logging';
import { type Mailer } from '@/core/mailer/mailer';
import type UserSubscriptionRepository from '../../domain/repository/user-subscription.repository';
import { type TUserSubscription } from '../../domain/entities/user-subscription.entity';
import { container } from 'tsyringe';

jest.mock('@/core/decorators/cron-job.decorator', () => ({
	CronJob: () => () => {},
}));

jest.mock('tsyringe', () => {
	const actual = jest.requireActual('tsyringe');
	return { ...actual, container: { ...actual.container, resolve: jest.fn() } };
});

// Import after mocks are set up
import { CancellationReminderCronJob } from '../cancellation-reminder.cron-job';

describe('CancellationReminderCronJob', () => {
	let job: CancellationReminderCronJob;
	let mockLogger: MockProxy<Logger>;
	let mockMailer: MockProxy<Mailer>;
	let mockRepository: MockProxy<UserSubscriptionRepository>;
	let mockAddonRepository: Record<string, jest.Mock>;
	let mockEnforceCustomDomainLimit: Record<string, jest.Mock>;
	let mockEntitlementService: Record<string, jest.Mock>;
	let mockClerkClient: Record<string, jest.Mock>;

	const mockSubscription = {
		userId: 'user-123',
		currentPeriodEnd: new Date('2026-05-01'),
	} as TUserSubscription;

	beforeEach(() => {
		mockLogger = mock<Logger>();
		mockMailer = mock<Mailer>();
		mockRepository = mock<UserSubscriptionRepository>();

		mockAddonRepository = {
			findPendingCancellationReminders: jest.fn().mockResolvedValue([]),
			findPendingReductionReminders: jest.fn().mockResolvedValue([]),
			markCancellationReminderSent: jest.fn(),
		};
		mockEnforceCustomDomainLimit = { execute: jest.fn().mockResolvedValue({ disabled: [] }) };
		mockEntitlementService = {
			getCustomDomainLimit: jest.fn().mockResolvedValue({ baseLimit: 1 }),
		};
		mockClerkClient = {
			getUser: jest.fn().mockResolvedValue({
				emailAddresses: [{ emailAddress: 'user@example.com' }],
				firstName: 'Jane',
			}),
			getUserInfo: jest.fn().mockResolvedValue({ email: '', firstName: undefined }),
		};

		(container.resolve as jest.Mock).mockImplementation((token: unknown) => {
			const name = typeof token === 'function' ? token.name : String(token);
			switch (name) {
				case 'Logger':
					return mockLogger;
				case 'UserSubscriptionRepository':
					return mockRepository;
				case 'Mailer':
					return mockMailer;
				case 'UserAddonSubscriptionRepository':
					return mockAddonRepository;
				case 'EnforceCustomDomainLimitUseCase':
					return mockEnforceCustomDomainLimit;
				case 'CustomDomainEntitlementService':
					return mockEntitlementService;
				case 'ClerkClient':
					return mockClerkClient;
				default:
					return {};
			}
		});

		job = new CancellationReminderCronJob();
		(job as unknown as { logger: Logger }).logger = mockLogger;
	});

	afterEach(() => {
		jest.clearAllMocks();
	});

	it('should do nothing when no pending reminders exist', async () => {
		mockRepository.findPendingCancellationReminders.mockResolvedValue([]);

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockLogger.debug).toHaveBeenCalledWith('No cancellation reminders to send');
		expect(mockMailer.sendMail).not.toHaveBeenCalled();
	});

	it('should send reminder email and mark as sent', async () => {
		mockRepository.findPendingCancellationReminders.mockResolvedValue([mockSubscription]);
		mockMailer.getTemplate.mockResolvedValue(jest.fn().mockReturnValue('<html>reminder</html>'));

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockMailer.sendMail).toHaveBeenCalledWith(
			expect.objectContaining({
				to: 'user@example.com',
				subject: 'Reminder: Your QRcodly Subscription Is Ending Soon',
			}),
		);
		expect(mockRepository.markCancellationReminderSent).toHaveBeenCalledWith('user-123');
	});

	it('should send the reminder to the primary address, not to an older one', async () => {
		mockRepository.findPendingCancellationReminders.mockResolvedValue([mockSubscription]);
		mockMailer.getTemplate.mockResolvedValue(jest.fn().mockReturnValue('<html>reminder</html>'));
		mockClerkClient.getUser.mockResolvedValue({
			primaryEmailAddress: { emailAddress: 'current@example.com' },
			emailAddresses: [
				{ emailAddress: 'replaced@example.com' },
				{ emailAddress: 'current@example.com' },
			],
			firstName: 'Jane',
		});

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockMailer.sendMail).toHaveBeenCalledWith(
			expect.objectContaining({ to: 'current@example.com' }),
		);
	});

	it('should skip user without email address', async () => {
		mockRepository.findPendingCancellationReminders.mockResolvedValue([mockSubscription]);

		mockClerkClient.getUser.mockResolvedValue({ emailAddresses: [], firstName: null });

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockLogger.warn).toHaveBeenCalledWith(
			'subscription.cancellationReminder.noEmail',
			expect.anything(),
		);
		expect(mockMailer.sendMail).not.toHaveBeenCalled();
	});

	it('should log error and continue when sending fails for a subscription', async () => {
		mockRepository.findPendingCancellationReminders.mockResolvedValue([mockSubscription]);

		mockMailer.getTemplate.mockRejectedValue(new Error('Template error'));

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockLogger.error).toHaveBeenCalledWith(
			'subscription.cancellationReminderFailed',
			expect.objectContaining({ error: expect.any(Error) }),
		);
	});
});
