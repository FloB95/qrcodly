import pino, { type Logger as PinoLogger, type LoggerOptions } from 'pino';
import { requestContext } from '@fastify/request-context';
import { logger as sentryLogger } from '@sentry/node';
import { singleton } from 'tsyringe';
import { env } from '@/core/config/env';
import { type ILogger } from '../interface/logger.interface';
import { IN_TEST, LOGGER_REDACT_PATHS } from '../config/constants';

/**
 * Pino only applies its error serializer to the `err` key, and `message`/`stack` are
 * non-enumerable on Error — so a raw Error logged under `error` would end up as `{}`.
 * Non-Errors pass through untouched: call sites that hand-build an error object would
 * otherwise get their `type` overwritten with "Object".
 */
export const errorSerializer = (error: unknown) =>
	error instanceof Error ? pino.stdSerializers.err(error) : error;

/**
 * JSON lines in production, so Dozzle and Loki can read the fields; readable text locally.
 * Levels are written by name because log viewers do not know pino's numeric ones.
 */
const outputOptions: LoggerOptions =
	env.NODE_ENV === 'production'
		? {
				timestamp: pino.stdTimeFunctions.isoTime,
				formatters: { level: (label) => ({ level: label }) },
			}
		: { transport: { target: 'pino-pretty' } };

/**
 * Ties together all lines one request causes, background work it starts included. Empty outside
 * of requests (cron jobs, startup).
 */
export const requestIdMixin = () => {
	const requestId = requestContext.get('requestId');
	return requestId ? { requestId } : {};
};

/**
 * Implementation of the ILogger interface using Pino.
 */
@singleton()
export class Logger implements ILogger {
	private logger: PinoLogger;

	constructor() {
		this.logger = pino({
			level: env.LOG_LEVEL,
			...outputOptions,
			mixin: requestIdMixin,
			name: 'backend-log',
			enabled: !IN_TEST,
			serializers: {
				error: errorSerializer,
			},
			redact: {
				paths: LOGGER_REDACT_PATHS,
				censor: '***',
			},
		});
	}

	getLoggerInstance(): PinoLogger {
		return this.logger;
	}

	debug(message: string, obj?: object): void {
		this.logger.debug(obj, message);
		sentryLogger.debug(message, obj as Record<string, unknown>);
	}

	info(message: string, obj?: object): void {
		this.logger.info(obj, message);
		sentryLogger.info(message, obj as Record<string, unknown>);
	}

	warn(message: string, obj?: object): void {
		this.logger.warn(obj, message);
		sentryLogger.warn(message, obj as Record<string, unknown>);
	}

	error(message: string, obj?: object): void {
		this.logger.error(obj, message);
		sentryLogger.error(message, obj as Record<string, unknown>);
	}

	fatal(message: string, obj?: object): void {
		this.logger.fatal(obj, message);
		sentryLogger.fatal(message, obj as Record<string, unknown>);
	}
}
