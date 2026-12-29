import pino from 'pino';
import { env } from './env.js';

/**
 * Structured logging for the MCP server: JSON lines on stdout in production, readable text
 * locally. Tagged `name: "mcp-log"`, the backend uses `name: "backend-log"`.
 *
 * Deliberately never logs tool arguments or results: WiFi passwords, vCard contact details and
 * email addresses all pass through these tools, and the logs have a far wider audience than the
 * API itself.
 */
export const logger = pino({
	level: env.LOG_LEVEL,
	name: 'mcp-log',
	base: { env: env.NODE_ENV },
	...(env.NODE_ENV === 'production'
		? {
				timestamp: pino.stdTimeFunctions.isoTime,
				formatters: { level: (label: string) => ({ level: label }) },
			}
		: { transport: { target: 'pino-pretty' } }),
});

/** Identifies the connected agent, as reported during MCP `initialize`. */
export interface McpClientInfo {
	name?: string;
	version?: string;
	protocolVersion?: string;
}

/**
 * One row per tool invocation — the table that answers "which tools do agents actually reach
 * for, and where do they fail".
 */
export function logToolCall(fields: {
	tool: string;
	outcome: 'ok' | 'error';
	durationMs: number;
	sessionId?: string;
	client?: McpClientInfo;
	errorType?: string;
	status?: number;
	message?: string;
}): void {
	logger.info(
		{
			mcp: {
				...fields,
				durationMs: Math.round(fields.durationMs),
				message: fields.message?.slice(0, 300),
			},
		},
		'mcp.tool.call',
	);
}
