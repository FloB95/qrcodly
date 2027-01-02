import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SignInForm } from '@/components/auth/AuthForms';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import type { DefaultPageParams } from '@/types/page';

export async function generateMetadata({ params }: DefaultPageParams): Promise<Metadata> {
	const { locale } = await params;
	const t = await getTranslations({ locale, namespace: 'auth' });
	return {
		title: t('signIn.metaTitle'),
		robots: { index: false, follow: false },
	};
}

// Rendered by us so it shows the newsletter notice from our Clerk localization (Clerk's hosted
// pages would not).
export default async function SignInPage({ params }: DefaultPageParams) {
	const { locale } = await params;

	return (
		<AuthPageLayout locale={locale} flow="signIn">
			<SignInForm locale={locale} />
		</AuthPageLayout>
	);
}
