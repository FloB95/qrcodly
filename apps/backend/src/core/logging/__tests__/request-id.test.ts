import { container } from 'tsyringe';
import type { FastifyInstance } from 'fastify';
import {
	createQrCodeRequest,
	generateQrCodeDto,
	getTestContext,
} from '@/modules/qr-code/http/__tests__/utils';
import { Logger, requestIdMixin } from '../logger';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('request id in logs', () => {
	let testServer: FastifyInstance;
	let accessToken: string;

	beforeAll(async () => {
		({ testServer, accessToken } = await getTestContext());
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('is the same for all lines of a request and differs between parallel requests', async () => {
		const lines: { message: string; requestId?: string }[] = [];
		jest.spyOn(container.resolve(Logger), 'info').mockImplementation((message) => {
			lines.push({ message, ...requestIdMixin() });
		});

		const responses = await Promise.all([
			createQrCodeRequest(testServer, generateQrCodeDto(), accessToken),
			createQrCodeRequest(testServer, generateQrCodeDto(), accessToken),
		]);
		responses.forEach((response) => expect(response.statusCode).toBe(201));

		const idsOf = (message: string) =>
			lines
				.filter((line) => line.message === message)
				.map((line) => line.requestId)
				.sort();

		const requestIds = idsOf('qrCode.created');
		expect(new Set(requestIds).size).toBe(2);
		requestIds.forEach((id) => expect(id).toMatch(UUID));

		// The preview image is uploaded by an event handler that outlives the response
		for (let i = 0; i < 100 && idsOf('file.uploaded').length < 2; i++) await sleep(50);
		expect(idsOf('file.uploaded')).toEqual(requestIds);
	});

	it('is left out outside of a request', () => {
		expect(requestIdMixin()).toEqual({});
	});
});
