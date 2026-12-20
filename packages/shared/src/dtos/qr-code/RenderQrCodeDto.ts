import { z } from 'zod';
import { QrCodeOptionsSchema } from '../../schemas/QrCode';

export const RENDER_QR_CODE_FORMATS = ['png', 'webp', 'jpeg', 'svg', 'pdf'] as const;

export const RENDER_QR_CODE_MIME_TYPES: Record<(typeof RENDER_QR_CODE_FORMATS)[number], string> = {
	png: 'image/png',
	webp: 'image/webp',
	jpeg: 'image/jpeg',
	svg: 'image/svg+xml',
	pdf: 'application/pdf',
};

export const RenderQrCodeDto = z.object({
	config: QrCodeOptionsSchema,
	data: z.string().min(1).max(4000),
	format: z.enum(RENDER_QR_CODE_FORMATS).optional(),
	sizePx: z.number().int().positive().max(4096).optional(),
	// PNG and PDF only. PNG gets DPI metadata, PDF a page of this size, so layout
	// apps place the file at this physical size (in millimetres).
	printSizeMm: z.number().positive().max(500).optional(),
});

export type TRenderQrCodeDto = z.infer<typeof RenderQrCodeDto>;
export type TRenderQrCodeFormat = (typeof RENDER_QR_CODE_FORMATS)[number];
