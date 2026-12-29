import PDFDocument from 'pdfkit';
import SVGtoPDF from 'svg-to-pdfkit';
import svgpath from 'svgpath';
import { JSDOM } from 'jsdom';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Pure black in CSS notation: black ink alone, as layout apps print their own black. */
const PRINT_BLACK = 'device-cmyk(0 0 0 1)';

/** `PRINT_BLACK` as PDFKit takes it; the library's types only know RGB. */
const PRINT_BLACK_INK = [[0, 0, 0, 100], 1] as unknown as SVGtoPDF.Color;

const RGB_FUNCTION = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

/**
 * A solid fill as the PDF library reads it. Pure black becomes black ink alone: left as RGB, print
 * mixes it from four inks, and the slightest misregistration blurs the modules. A fully transparent
 * fill is not drawn at all. `rgb()` and `rgba()` are spelled the one way the library parses, as it
 * drops every other spelling.
 */
function toPrintFill(fill: string): string {
	const color = fill.trim();
	if (/^(#000|#000000|black)$/i.test(color)) return PRINT_BLACK;

	const rgb = RGB_FUNCTION.exec(color);
	if (!rgb) return color;
	const [red, green, blue] = [rgb[1], rgb[2], rgb[3]].map((value) => Math.min(255, Number(value)));
	const alpha = Math.min(1, Number(rgb[4] ?? 1));
	if (alpha === 0) return 'none';
	if (alpha < 1) return `rgba(${red},${green},${blue},${alpha})`;
	return `${red},${green},${blue}` === '0,0,0' ? PRINT_BLACK : `rgb(${red},${green},${blue})`;
}

/** Path data of a clip shape in the coordinates of the whole image, its transform applied. */
function shapeToPathData(shape: Element): string | null {
	const attr = (name: string) => Number(shape.getAttribute(name) ?? 0);
	let d: string;
	switch (shape.tagName.toLowerCase()) {
		case 'path':
			d = shape.getAttribute('d') ?? '';
			break;
		case 'rect': {
			const [x, y, width, height] = [attr('x'), attr('y'), attr('width'), attr('height')];
			d = `M${x} ${y}H${x + width}V${y + height}H${x}Z`;
			break;
		}
		case 'circle': {
			const [cx, cy, r] = [attr('cx'), attr('cy'), attr('r')];
			d = `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
			break;
		}
		default:
			return null;
	}
	const transform = shape.getAttribute('transform');
	const path = transform ? svgpath(d).transform(transform) : svgpath(d);
	return path.abs().round(3).toString();
}

/**
 * qr-code-styling paints every color as a rect clipped to the modules. In PDF that becomes a soft
 * mask, which viewers show with hairlines between modules and print workflows may rasterize. Each
 * such rect becomes one plain path of its clip shapes instead, filled with the rect's color.
 */
function flattenClipPaths(svg: string): string {
	const document = new JSDOM(svg, { contentType: 'image/svg+xml' }).window.document;

	for (const target of document.querySelectorAll('rect[clip-path]')) {
		const id = /#([^'")]+)/.exec(target.getAttribute('clip-path') ?? '')?.[1];
		const clipPath = id ? document.getElementById(id) : null;
		if (!clipPath) continue;

		const pathDataByRule = new Map<string, string>();
		for (const shape of clipPath.children) {
			const d = shapeToPathData(shape);
			if (!d) continue;
			const rule = shape.getAttribute('clip-rule') ?? 'nonzero';
			pathDataByRule.set(rule, (pathDataByRule.get(rule) ?? '') + d);
		}

		const paths = [...pathDataByRule].map(([rule, d]) => {
			const path = document.createElementNS(SVG_NS, 'path');
			path.setAttribute('d', d);
			path.setAttribute('fill', toPrintFill(target.getAttribute('fill') ?? '#000'));
			path.setAttribute('fill-rule', rule);
			return path;
		});
		target.replaceWith(...paths);
		clipPath.remove();
	}

	return document.documentElement.outerHTML;
}

/** A QR code SVG as a one-page vector PDF of `sizePt` × `sizePt` points. */
export function renderQrCodePdf(svg: string, sizePt: number): Promise<Buffer> {
	const pdf = new PDFDocument({ size: [sizePt, sizePt], margin: 0, pdfVersion: '1.4' });
	const chunks: Buffer[] = [];

	return new Promise((resolve, reject) => {
		pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
		pdf.on('end', () => resolve(Buffer.concat(chunks)));
		pdf.on('error', reject);
		SVGtoPDF(pdf, flattenClipPaths(svg), 0, 0, {
			width: sizePt,
			height: sizePt,
			preserveAspectRatio: 'xMidYMid meet',
			assumePt: true,
			colorCallback: (color, raw) => (raw === PRINT_BLACK ? PRINT_BLACK_INK : color),
		});
		pdf.end();
	});
}
