import { container, injectable } from 'tsyringe';
import { CronJob } from '@/core/decorators/cron-job.decorator';
import { AbstractCronJob } from '@/core/jobs/abstract.cron-job';
import { ReportSignupAdConversionsUseCase } from '../useCase/report-signup-ad-conversions.use-case';

/**
 * Reports sign-ups that started with a Google ad to Google Ads and follows up on Google's
 * answer. Hourly, so a sign-up is settled about a day after it was made.
 */
@injectable()
@CronJob()
export class ReportSignupAdConversionsCronJob extends AbstractCronJob {
	schedule = '40 * * * *';

	protected async execute(): Promise<void> {
		await container.resolve(ReportSignupAdConversionsUseCase).execute();
	}
}
