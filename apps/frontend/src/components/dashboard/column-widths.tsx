'use client';

import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ComponentProps,
	type CSSProperties,
	type ReactNode,
} from 'react';
import { useTranslations } from 'next-intl';
import { TableCell, TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';

const MIN_WIDTH = 60;
const MAX_WIDTH = 1000;
const KEYBOARD_STEP = 16;
/** Pixels the pointer has to travel before a press on a handle resizes, so a double-click never does. */
const DRAG_THRESHOLD = 3;

const clampWidth = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));

/**
 * Style of a body cell in a resizable column. The column keeps its automatic width, at most
 * `autoMaxWidth`, until the table sets a width for it through its `--col-<column>` variable.
 */
const cellStyle = (column: string, autoMaxWidth?: number): CSSProperties => ({
	width: `var(--col-${column}, auto)`,
	minWidth: `var(--col-${column}, 0px)`,
	maxWidth: `var(--col-${column}, ${autoMaxWidth ? `${autoMaxWidth}px` : 'none'})`,
});

export type TColumnWidths = {
	/**
	 * The widths as CSS variables, for the table element; every cell of a column reads its own.
	 * Once columns have a width, `--col-rest` lets the last column take the space they leave.
	 */
	tableStyle: CSSProperties;
	widths: Record<string, number>;
	resizing: string | null;
	startResize: (column: string, measured: Record<string, number>) => void;
	resize: (column: string, width: number) => void;
	endResize: () => void;
	reset: (column: string) => void;
};

/** Reads the stored widths, keeping only sane numbers; none when storage is blocked or unreadable. */
function readStoredWidths(storageKey: string): Record<string, number> {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
		if (!stored || typeof stored !== 'object') return {};
		const widths: Record<string, number> = {};
		for (const [column, value] of Object.entries(stored)) {
			if (typeof value === 'number' && Number.isFinite(value)) widths[column] = clampWidth(value);
		}
		return widths;
	} catch {
		return {};
	}
}

/** Stores the widths; returns false when storage is blocked, then they last for this visit only. */
function writeStoredWidths(storageKey: string, widths: Record<string, number>): boolean {
	try {
		if (Object.keys(widths).length === 0) localStorage.removeItem(storageKey);
		else localStorage.setItem(storageKey, JSON.stringify(widths));
		return true;
	} catch {
		return false;
	}
}

/**
 * Rendered widths of the resizable columns that are visible in the header row of `handle`, exact
 * to the fraction of a pixel: a rounded width would move the layout or cut off a header label.
 */
function measureColumns(handle: HTMLElement): Record<string, number> {
	const widths: Record<string, number> = {};
	const cells = handle.closest('tr')?.querySelectorAll<HTMLElement>('th[data-column]') ?? [];
	for (const cell of cells) {
		const { width } = cell.getBoundingClientRect();
		if (width > 0 && cell.dataset.column) widths[cell.dataset.column] = width;
	}
	return widths;
}

/**
 * Widths of a table's resizable columns. A table lays itself out automatically until the first
 * resize; from then on its columns keep the widths they had, so only the dragged one changes. The
 * widths are stored in this browser: every person on every device keeps their own layout.
 */
export function useColumnWidths(storageKey: string): TColumnWidths {
	const [widths, setWidths] = useState<Record<string, number>>({});
	const [resizing, setResizing] = useState<string | null>(null);
	const [loaded, setLoaded] = useState(false);

	useEffect(() => {
		setWidths(readStoredWidths(storageKey));
		setLoaded(true);
	}, [storageKey]);

	useEffect(() => {
		if (loaded && !resizing) writeStoredWidths(storageKey, widths);
	}, [loaded, resizing, widths, storageKey]);

	const startResize = useCallback((column: string, measured: Record<string, number>) => {
		setWidths((prev) => {
			const next = { ...prev };
			for (const [name, width] of Object.entries(measured)) next[name] ??= clampWidth(width);
			return next;
		});
		setResizing(column);
	}, []);

	const resize = useCallback((column: string, width: number) => {
		setWidths((prev) => ({ ...prev, [column]: clampWidth(Math.round(width)) }));
	}, []);

	const reset = useCallback((column: string) => {
		setWidths((prev) => {
			const next = { ...prev };
			delete next[column];
			return next;
		});
	}, []);

	const endResize = useCallback(() => setResizing(null), []);

	const tableStyle = useMemo(() => {
		const variables = Object.entries(widths).map(([column, width]) => [
			`--col-${column}`,
			`${width}px`,
		]);
		if (variables.length > 0) variables.push(['--col-rest', 'auto']);
		return Object.fromEntries(variables) as CSSProperties;
	}, [widths]);

	return { tableStyle, widths, resizing, startResize, resize, endResize, reset };
}

/**
 * Header cell of a resizable column. The line on its right edge is the handle: drag it or use the
 * arrow keys to resize, double-click it to give the column its automatic width back.
 */
export function ResizableTableHead({
	column,
	columns,
	autoMaxWidth,
	className,
	children,
}: {
	column: string;
	columns: TColumnWidths;
	autoMaxWidth?: number;
	className?: string;
	children: ReactNode;
}) {
	const t = useTranslations('general');
	const drag = useRef<{ x: number; measured: Record<string, number>; moved: boolean } | null>(null);
	const width = columns.widths[column];
	const isResizing = columns.resizing === column;

	const stop = (e: React.PointerEvent<HTMLDivElement>) => {
		if (!drag.current) return;
		drag.current = null;
		e.currentTarget.releasePointerCapture(e.pointerId);
		columns.endResize();
	};

	return (
		<TableHead
			data-column={column}
			className={cn('relative', className)}
			style={
				width === undefined
					? { maxWidth: autoMaxWidth }
					: { width, minWidth: width, maxWidth: width }
			}
		>
			<span className="block truncate">{children}</span>
			<div
				role="separator"
				aria-orientation="vertical"
				aria-label={t('resizeColumn')}
				aria-valuenow={width}
				aria-valuemin={MIN_WIDTH}
				aria-valuemax={MAX_WIDTH}
				tabIndex={0}
				title={t('resizeColumn')}
				data-resizing={isResizing || undefined}
				className="group/handle absolute inset-y-0 -right-2 z-10 flex w-4 cursor-col-resize touch-none select-none justify-center outline-none"
				onPointerDown={(e) => {
					if (e.button !== 0) return;
					e.preventDefault();
					e.currentTarget.setPointerCapture(e.pointerId);
					drag.current = { x: e.clientX, measured: measureColumns(e.currentTarget), moved: false };
				}}
				onPointerMove={(e) => {
					if (!drag.current) return;
					const delta = e.clientX - drag.current.x;
					if (!drag.current.moved) {
						if (Math.abs(delta) < DRAG_THRESHOLD) return;
						drag.current.moved = true;
						columns.startResize(column, drag.current.measured);
					}
					columns.resize(column, (drag.current.measured[column] ?? MIN_WIDTH) + delta);
				}}
				onPointerUp={stop}
				onPointerCancel={stop}
				onDoubleClick={() => columns.reset(column)}
				onKeyDown={(e) => {
					if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
					e.preventDefault();
					const measured = measureColumns(e.currentTarget);
					const step = e.key === 'ArrowLeft' ? -KEYBOARD_STEP : KEYBOARD_STEP;
					columns.startResize(column, measured);
					columns.resize(column, (measured[column] ?? MIN_WIDTH) + step);
					columns.endResize();
				}}
			>
				<span className="my-auto h-4 w-px -translate-x-1/2 rounded-full bg-foreground/25 transition-all group-hover/handle:h-full group-hover/handle:w-[2px] group-hover/handle:rounded-none group-hover/handle:bg-primary group-focus-visible/handle:h-full group-focus-visible/handle:w-[2px] group-focus-visible/handle:rounded-none group-focus-visible/handle:bg-primary group-data-[resizing]/handle:h-full group-data-[resizing]/handle:w-[2px] group-data-[resizing]/handle:rounded-none group-data-[resizing]/handle:bg-primary" />
			</div>
		</TableHead>
	);
}

/** Body cell of a resizable column: follows the column's width and cuts off what does not fit. */
export function ResizableTableCell({
	column,
	autoMaxWidth,
	className,
	...props
}: ComponentProps<typeof TableCell> & { column: string; autoMaxWidth?: number }) {
	return (
		<TableCell
			className={cn('truncate', className)}
			style={cellStyle(column, autoMaxWidth)}
			{...props}
		/>
	);
}
