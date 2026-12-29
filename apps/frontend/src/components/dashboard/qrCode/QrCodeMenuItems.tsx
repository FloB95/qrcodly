'use client';

import type { ComponentType } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { TQrCodeWithRelationsResponseDto, TFileExtension } from '@shared/schemas';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface MenuComponents {
	Item: ComponentType<any>;
	Label: ComponentType<any>;
	Separator: ComponentType<any>;
	Sub: ComponentType<any>;
	SubTrigger: ComponentType<any>;
	SubContent: ComponentType<any>;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface QrCodeMenuItemsActionProps {
	qr: TQrCodeWithRelationsResponseDto;
	onShare: () => void;
	onDownloadQrCode: (ext: TFileExtension) => Promise<void>;
	onDownloadContentFile: () => void;
	onToggle: () => void;
	onSaveAsTemplate: () => void;
	onDuplicate: () => void;
	onDelete: () => void;
	/** Only where the QR code's short URL runs over a custom domain, the one place an alias works. */
	onSetAlias?: () => void;
	showContentFileDownload: boolean;
	contentFileLabel: string;
	isConfigDefault: boolean;
}

interface QrCodeMenuItemsProps extends QrCodeMenuItemsActionProps {
	components: MenuComponents;
}

export const QrCodeMenuItems = ({
	components: { Item, Label, Separator, Sub, SubTrigger, SubContent },
	qr,
	onShare,
	onDownloadQrCode,
	onDownloadContentFile,
	onToggle,
	onSaveAsTemplate,
	onDuplicate,
	onDelete,
	onSetAlias,
	showContentFileDownload,
	contentFileLabel,
	isConfigDefault,
}: QrCodeMenuItemsProps) => {
	const t = useTranslations();
	const tTemplates = useTranslations('templates');

	// A QR code whose destination we blocked: it cannot be re-enabled, shared or copied.
	const isBlocked = qr.shortUrl?.safetyStatus === 'blocked';

	const qrCodeFormatItems = (
		<>
			<Item className="cursor-pointer" onClick={() => void onDownloadQrCode('svg')}>
				SVG
			</Item>
			<Item className="cursor-pointer" onClick={() => void onDownloadQrCode('jpeg')}>
				JPG
			</Item>
			<Item className="cursor-pointer" onClick={() => void onDownloadQrCode('webp')}>
				WEBP
			</Item>
			<Item className="cursor-pointer" onClick={() => void onDownloadQrCode('png')}>
				PNG
			</Item>
		</>
	);

	return (
		<>
			<Label>{t('qrCode.actionsMenu.title')}</Label>
			<Separator />

			<Item asChild>
				<Link className="cursor-pointer" href={`/dashboard/qr-codes/${qr.id}`}>
					{t('qrCode.actionsMenu.view')}
				</Link>
			</Item>

			<Item asChild>
				<Link className="cursor-pointer" href={`/dashboard/qr-codes/${qr.id}/edit`}>
					{t('qrCode.actionsMenu.edit')}
				</Link>
			</Item>

			{onSetAlias && (
				<Item onClick={() => onSetAlias()} className="cursor-pointer">
					{qr.shortUrl?.alias ? t('shortUrl.alias.menuChange') : t('shortUrl.alias.menuSet')}
				</Item>
			)}

			<Sub>
				<SubTrigger>{t('qrCode.download.downloadBtn')}</SubTrigger>
				<SubContent>
					{/* only nest the image formats when there is a second download to choose from */}
					{showContentFileDownload ? (
						<>
							<Sub>
								<SubTrigger>QR Code</SubTrigger>
								<SubContent>{qrCodeFormatItems}</SubContent>
							</Sub>
							<Item className="cursor-pointer" onClick={() => onDownloadContentFile()}>
								{contentFileLabel}
							</Item>
						</>
					) : (
						qrCodeFormatItems
					)}
				</SubContent>
			</Sub>

			{/* both hand out a usable copy of a destination we disabled — the API refuses them too */}
			<Item onClick={() => onShare()} className="cursor-pointer" disabled={isBlocked}>
				{t('general.share')}
			</Item>

			<Item onClick={() => onDuplicate()} className="cursor-pointer" disabled={isBlocked}>
				{t('general.duplicate')}
			</Item>

			{!isConfigDefault && (
				<Item onClick={() => onSaveAsTemplate()} className="cursor-pointer">
					{tTemplates('saveAsBtn')}
				</Item>
			)}

			{qr.shortUrl && (
				<>
					{/* Blocked for safety: the API refuses to switch it back on, so the UI must not offer it */}
					<Item onClick={() => onToggle()} className="cursor-pointer" disabled={isBlocked}>
						{qr.shortUrl.isActive
							? t('qrCode.actionsMenu.disableShortUrl')
							: t('qrCode.actionsMenu.enableShortUrl')}
					</Item>
					{isBlocked && (
						<Label className="max-w-[16rem] text-xs font-normal text-muted-foreground">
							{t('shortUrl.safety.blocked.menuHint')}
						</Label>
					)}
				</>
			)}

			<Separator />
			<Item
				className="text-destructive focus:text-destructive cursor-pointer"
				onClick={() => onDelete()}
			>
				{t('qrCode.actionsMenu.delete')}
			</Item>
		</>
	);
};
