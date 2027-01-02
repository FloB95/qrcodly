/** The Google Data Manager API answered with an error status */
export class GoogleDataManagerApiError extends Error {
	constructor(
		readonly status: number,
		operation: string,
		readonly reason?: string,
	) {
		super(`Google Data Manager ${operation} returned ${status}${reason ? `: ${reason}` : ''}`);
		this.name = 'GoogleDataManagerApiError';
	}
}
