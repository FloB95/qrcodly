import { container, injectable } from 'tsyringe';
import { CronJob } from '@/core/decorators/cron-job.decorator';
import { AbstractCronJob } from '@/core/jobs/abstract.cron-job';
import { ReportPurchaseAdConversionsUseCase } from '../useCase/report-purchase-ad-conversions.use-case';

/**
 * Reports Pro purchases that started with a Google ad to Google Ads and follows up on Google's
 * answer. Hourly, so a purchase is settled about a day after it was made.
 */
@injectable()
@CronJob()
export class ReportPurchaseAdConversionsCronJob extends AbstractCronJob {
	schedule = '20 * * * *';

	protected async execute(): Promise<void> {
		await container.resolve(ReportPurchaseAdConversionsUseCase).execute();
	}
}
