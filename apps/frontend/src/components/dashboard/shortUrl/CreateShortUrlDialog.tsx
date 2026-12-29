'use client';

import { type ReactNode, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { PlusIcon } from '@heroicons/react/24/outline';
import { CreateShortUrlForm } from './CreateShortUrlForm';

type CreateShortUrlDialogProps = {
	trigger?: ReactNode;
};

export function CreateShortUrlDialog({ trigger }: CreateShortUrlDialogProps) {
	const t = useTranslations('shortUrl');
	const [open, setOpen] = useState(false);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				{trigger ?? (
					<Button size="sm" className="gap-2">
						<PlusIcon className="size-4" />
						<span className="sm:hidden lg:inline whitespace-nowrap">{t('createBtn')}</span>
					</Button>
				)}
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('create.title')}</DialogTitle>
				</DialogHeader>
				<CreateShortUrlForm
					onCreated={() => {
						toast({ title: t('create.success'), description: t('create.successDescription') });
						setOpen(false);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
