import { writeTempFile } from './uxp';

declare const require: ((id: string) => unknown) | undefined;

type ScriptPreferences = { measurementUnit: unknown };
type DocumentPreferences = { pageWidth: unknown; pageHeight: unknown };

type Link = {
	isValid: boolean;
	parent: { localDisplaySetting: unknown };
	unlink: () => void;
};
type PdfPlacePreferences = { pageNumber: number; pdfCrop: unknown; transparentBackground: boolean };

type IndesignDocument = {
	isValid: boolean;
	selection: Array<{ isValid: boolean; place: (path: string) => void }>;
	placeBehavior?: { place: (path: string) => void };
	documentPreferences?: DocumentPreferences;
	links: { itemByName: (name: string) => Link };
	placeGuns: { loaded: boolean };
};

type IndesignApp = {
	activeDocument?: IndesignDocument;
	scriptPreferences?: ScriptPreferences;
	MeasurementUnits?: { MILLIMETERS: unknown };
	pdfPlacePreferences: PdfPlacePreferences;
	addEventListener: (eventType: string, handler: () => void) => void;
	removeEventListener: (eventType: string, handler: () => void) => void;
	place: (path: string) => void;
};

/** The enums InDesign exports next to `app`. */
type IndesignEnums = {
	PDFCrop: { CROP_MEDIA: unknown };
	DisplaySettingOptions: { HIGH_QUALITY: unknown };
};

type GetIndesignResult = { app: IndesignApp; enums: IndesignEnums } | { error: string };

function getIndesign(): GetIndesignResult {
	const req: ((id: string) => unknown) | undefined =
		typeof require === 'function'
			? require
			: (globalThis as unknown as { require?: (id: string) => unknown }).require;

	if (typeof req !== 'function') {
		return { error: 'UXP require() is not available in this runtime' };
	}

	let mod: unknown;
	try {
		mod = req('indesign');
	} catch (err) {
		return {
			error: `require("indesign") threw: ${err instanceof Error ? err.message : String(err)}`,
		};
	}

	if (!mod || typeof mod !== 'object') {
		return { error: `require("indesign") returned ${mod === null ? 'null' : typeof mod}` };
	}

	const candidate = mod as { app?: unknown; activeDocument?: unknown };
	const enums = mod as IndesignEnums;
	if (candidate.app && typeof candidate.app === 'object')
		return { app: candidate.app as IndesignApp, enums };
	if (candidate.activeDocument !== undefined)
		return { app: candidate as unknown as IndesignApp, enums };

	return {
		error: `InDesign module has no .app and no .activeDocument (keys: ${Object.keys(candidate)
			.slice(0, 8)
			.join(',')})`,
	};
}

function resolveIndesign(): { app: IndesignApp; enums: IndesignEnums } {
	const result = getIndesign();
	if ('error' in result) throw new Error(`InDesign DOM not available — ${result.error}`);
	return result;
}

function resolveApp(): IndesignApp {
	return resolveIndesign().app;
}

const PAGE_FRACTION = 0.18;
const MIN_QR_MM = 20;
const MAX_QR_MM = 200;
const FALLBACK_QR_MM = 50;

function readPageSizeMm(app: IndesignApp): { widthMm: number; heightMm: number } | null {
	const docPrefs = app.activeDocument?.documentPreferences;
	const scriptPrefs = app.scriptPreferences;
	const mmUnit = app.MeasurementUnits?.MILLIMETERS;
	if (!docPrefs || !scriptPrefs || mmUnit === undefined) return null;

	const previousUnit = scriptPrefs.measurementUnit;
	try {
		scriptPrefs.measurementUnit = mmUnit;
		const widthMm = Number(docPrefs.pageWidth);
		const heightMm = Number(docPrefs.pageHeight);
		if (!Number.isFinite(widthMm) || !Number.isFinite(heightMm)) return null;
		return { widthMm, heightMm };
	} catch {
		return null;
	} finally {
		try {
			scriptPrefs.measurementUnit = previousUnit;
		} catch {
			/* ignore */
		}
	}
}

// Auto-size QR to ~18% of the active page's shorter side, clamped to a
// printable range. Falls back to FALLBACK_QR_MM if the page can't be read.
export function getAutoPlaceSizeMm(): number {
	const app = resolveApp();
	const size = readPageSizeMm(app);
	if (!size) return FALLBACK_QR_MM;
	const target = Math.min(size.widthMm, size.heightMm) * PAGE_FRACTION;
	return Math.max(MIN_QR_MM, Math.min(MAX_QR_MM, target));
}

/** Runs a step the placing does not depend on. False when InDesign refuses it. */
function attempt(step: () => void): boolean {
	try {
		step();
		return true;
	} catch {
		return false;
	}
}

type LinkedCode = { document: IndesignDocument; filename: string };

/** The InDesign events after which a code may have left the place cursor. */
const PLACED_EVENTS = ['afterPlace', 'afterSelectionChanged'];

/** Codes this plugin placed that InDesign still only links to. */
let linkedCodes: LinkedCode[] = [];

let watchesPlacing = false;

/**
 * Embeds a code and shows it in high quality. True once nothing is left to do for it, which is also
 * the case when its document is closed or the place cursor was emptied without placing it. A code
 * that still hangs on the cursor stays open.
 */
function settle({ document, filename }: LinkedCode, enums: IndesignEnums): boolean {
	if (!document.isValid) return true;

	const link = document.links.itemByName(filename);
	if (!link.isValid) return !document.placeGuns.loaded;

	attempt(() => {
		link.parent.localDisplaySetting = enums.DisplaySettingOptions.HIGH_QUALITY;
	});
	link.unlink();
	return true;
}

/**
 * Embeds the placed codes in their documents. A code that is only linked prints and exports from
 * its coarse preview once the file behind it is gone, and the plugin's files sit in a temporary
 * folder. InDesign is watched only while a code waits on the place cursor.
 */
function embedLinkedCodes(): void {
	attempt(() => {
		const { app, enums } = resolveIndesign();
		linkedCodes = linkedCodes.filter((code) => {
			let settled = false;
			attempt(() => {
				settled = settle(code, enums);
			});
			return !settled;
		});

		const hasOpenCodes = linkedCodes.length > 0;
		if (hasOpenCodes === watchesPlacing) return;
		for (const event of PLACED_EVENTS) {
			if (hasOpenCodes) app.addEventListener(event, embedLinkedCodes);
			else app.removeEventListener(event, embedLinkedCodes);
		}
		watchesPlacing = hasOpenCodes;
	});
}

/**
 * Makes InDesign place the first page of a PDF in full and without a white backing, whatever the
 * user's last Place dialog left behind: the default crops to the drawing, which would cut off the
 * margin set for the code. Returns the function that puts the user's settings back.
 */
function placeWholePage(app: IndesignApp, enums: IndesignEnums): () => void {
	let restore = (): boolean => true;

	attempt(() => {
		const preferences = app.pdfPlacePreferences;
		const { pageNumber, pdfCrop, transparentBackground } = preferences;
		restore = () =>
			attempt(() => {
				preferences.pageNumber = pageNumber;
				preferences.pdfCrop = pdfCrop;
				preferences.transparentBackground = transparentBackground;
			});

		preferences.pageNumber = 1;
		preferences.pdfCrop = enums.PDFCrop.CROP_MEDIA;
		preferences.transparentBackground = true;
	});

	return restore;
}

/**
 * Places a QR code PDF from the render endpoint: vector, so it stays sharp at any size and in
 * every export, and sized by its page to the millimetres it was rendered for. The code ends up
 * embedded in the document, either at once or as soon as it leaves the place cursor.
 */
export async function placePdfInActiveDocument(pdf: Blob, name: string): Promise<void> {
	const { app, enums } = resolveIndesign();
	const filename = `qrcodly-${name.replace(/[^a-zA-Z0-9_-]/g, '_')}-${Date.now()}.pdf`;
	const nativePath = await writeTempFile(filename, new Uint8Array(await pdf.arrayBuffer()));

	const doc = app.activeDocument;
	if (!doc) throw new Error('Open a document in InDesign first.');

	const restorePlacePreferences = placeWholePage(app, enums);
	try {
		if (doc.selection.length === 1 && doc.selection[0]?.isValid) {
			doc.selection[0].place(nativePath);
		} else if (doc.placeBehavior?.place) {
			doc.placeBehavior.place(nativePath);
		} else {
			app.place(nativePath);
		}
	} finally {
		restorePlacePreferences();
	}

	linkedCodes.push({ document: doc, filename });
	embedLinkedCodes();
}
