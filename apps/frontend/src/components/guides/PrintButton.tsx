'use client';

import { PrinterIcon } from '@heroicons/react/24/outline';

/** Opens the browser's print dialog, which also saves the page as a PDF. */
export function PrintButton({ label }: { label: string }) {
	return (
		<button
			type="button"
			onClick={() => window.print()}
			className="inline-flex cursor-pointer items-center gap-2 self-start rounded-xl bg-slate-900 px-6 py-3.5 font-semibold text-white transition hover:bg-slate-800 print:hidden"
		>
			<PrinterIcon className="size-5" aria-hidden="true" />
			{label}
		</button>
	);
}
