import 'reflect-metadata';
import { mock, type MockProxy } from 'jest-mock-extended';
import { type Logger } from '@/core/logging';
import { type Mailer } from '@/core/mailer/mailer';
import type UserSubscriptionRepository from '../../domain/repository/user-subscription.repository';
import { type DisableProFeaturesUseCase } from '../../useCase/disable-pro-features.use-case';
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
import { ProcessExpiredGracePeriodsCronJob } from '../process-expired-grace-periods.cron-job';

describe('ProcessExpiredGracePeriodsCronJob', () => {
	let job: ProcessExpiredGracePeriodsCronJob;
	let mockLogger: MockProxy<Logger>;
	let mockMailer: MockProxy<Mailer>;
	let mockRepository: MockProxy<UserSubscriptionRepository>;
	let mockDisableProFeatures: MockProxy<DisableProFeaturesUseCase>;
	let mockAddonRepository: Record<string, jest.Mock>;
	let mockEnforceCustomDomainLimit: Record<string, jest.Mock>;
	let mockSyncAddonWithPro: Record<string, jest.Mock>;
	let mockClerkClient: Record<string, jest.Mock>;

	const mockSubscription = {
		userId: 'user-123',
	} as TUserSubscription;

	beforeEach(() => {
		mockLogger = mock<Logger>();
		mockMailer = mock<Mailer>();
		mockRepository = mock<UserSubscriptionRepository>();
		mockDisableProFeatures = mock<DisableProFeaturesUseCase>();

		mockRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([]);
		mockAddonRepository = {
			findExpiredUnprocessedGracePeriods: jest.fn().mockResolvedValue([]),
			markAddonFeaturesDisabled: jest.fn(),
		};
		mockEnforceCustomDomainLimit = { execute: jest.fn().mockResolvedValue({ disabled: [] }) };
		mockSyncAddonWithPro = { cancelAtPeriodEnd: jest.fn(), resume: jest.fn() };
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
				case 'DisableProFeaturesUseCase':
					return mockDisableProFeatures;
				case 'Mailer':
					return mockMailer;
				case 'UserAddonSubscriptionRepository':
					return mockAddonRepository;
				case 'EnforceCustomDomainLimitUseCase':
					return mockEnforceCustomDomainLimit;
				case 'SyncAddonWithProUseCase':
					return mockSyncAddonWithPro;
				case 'ClerkClient':
					return mockClerkClient;
				default:
					return {};
			}
		});

		job = new ProcessExpiredGracePeriodsCronJob();
		(job as unknown as { logger: Logger }).logger = mockLogger;
	});

	afterEach(() => {
		jest.clearAllMocks();
	});

	it('should do nothing when no expired grace periods exist', async () => {
		mockRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([]);

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockLogger.debug).toHaveBeenCalledWith('No expired grace periods to process');
		expect(mockDisableProFeatures.execute).not.toHaveBeenCalled();
	});

	it('should disable pro features and send notification email', async () => {
		mockRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([mockSubscription]);
		mockMailer.getTemplate.mockResolvedValue(jest.fn().mockReturnValue('<html>disabled</html>'));

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockDisableProFeatures.execute).toHaveBeenCalledWith('user-123');
		expect(mockMailer.sendMail).toHaveBeenCalledWith(
			expect.objectContaining({
				to: 'user@example.com',
				subject: 'Your QRcodly Pro Features Have Been Disabled',
			}),
		);
		expect(mockLogger.info).toHaveBeenCalledWith(
			'subscription.gracePeriodExpired',
			expect.objectContaining({
				subscription: { userId: 'user-123' },
			}),
		);
	});

	it('should send the notification to the primary address, not to an older one', async () => {
		mockRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([mockSubscription]);
		mockMailer.getTemplate.mockResolvedValue(jest.fn().mockReturnValue('<html>disabled</html>'));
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

	it('should still disable features when user has no email', async () => {
		mockRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([mockSubscription]);

		mockClerkClient.getUser.mockResolvedValue({ emailAddresses: [], firstName: null });

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockDisableProFeatures.execute).toHaveBeenCalledWith('user-123');
		expect(mockMailer.sendMail).not.toHaveBeenCalled();
	});

	it('should log error and continue when processing a subscription fails', async () => {
		mockRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([mockSubscription]);
		mockDisableProFeatures.execute.mockRejectedValue(new Error('Disable failed'));

		await (job as unknown as { execute: () => Promise<void> }).execute();

		expect(mockLogger.error).toHaveBeenCalledWith(
			'subscription.gracePeriodProcessingFailed',
			expect.objectContaining({ error: expect.any(Error) }),
		);
	});

	describe('add-on grace periods', () => {
		const expiredAddon = { id: 'addon-1', userId: 'user-456' };

		it('should schedule the add-on to end when Pro lapses', async () => {
			mockRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([mockSubscription]);

			await (job as unknown as { execute: () => Promise<void> }).execute();

			expect(mockSyncAddonWithPro.cancelAtPeriodEnd).toHaveBeenCalledWith('user-123');
		});

		it('should enforce the limit and mark the add-on processed', async () => {
			mockAddonRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([expiredAddon]);
			mockEnforceCustomDomainLimit.execute.mockResolvedValue({ disabled: ['b.example.com'] });
			mockClerkClient.getUserInfo.mockResolvedValue({
				email: 'user@example.com',
				firstName: 'Jane',
			});
			mockMailer.getTemplate.mockResolvedValue(() => '<html></html>');

			await (job as unknown as { execute: () => Promise<void> }).execute();

			expect(mockEnforceCustomDomainLimit.execute).toHaveBeenCalledWith('user-456');
			expect(mockAddonRepository.markAddonFeaturesDisabled).toHaveBeenCalledWith(expiredAddon);
			expect(mockMailer.sendMail).toHaveBeenCalledWith(
				expect.objectContaining({ template: 'domain-addon-features-disabled' }),
			);
		});

		it('should still disable the add-on when the user has no email', async () => {
			mockAddonRepository.findExpiredUnprocessedGracePeriods.mockResolvedValue([expiredAddon]);
			mockClerkClient.getUserInfo.mockResolvedValue({ email: '' });

			await (job as unknown as { execute: () => Promise<void> }).execute();

			expect(mockAddonRepository.markAddonFeaturesDisabled).toHaveBeenCalled();
			expect(mockMailer.sendMail).not.toHaveBeenCalled();
		});
	});
});
