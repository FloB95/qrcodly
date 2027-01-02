import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SignUpForm } from '@/components/auth/AuthForms';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import type { DefaultPageParams } from '@/types/page';

export async function generateMetadata({ params }: DefaultPageParams): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: 'auth' });
	return {
		title: t('signUp.metaTitle'),
		robots: { index: false, follow: false },
	};
}

export default async function SignUpPage({ params }: DefaultPageParams) {
	const { locale } = await params;

	return (
		<AuthPageLayout locale={locale} flow="signUp">
			<SignUpForm locale={locale} />
		</AuthPageLayout>
	);
}
