'use client';

import { useEffect, useState } from 'react';
import { SignIn, SignUp } from '@clerk/nextjs';
import { captureAdClick } from '@/components/provider/AdClickCapture';
import { signInPath, signUpPath } from '@/i18n/routing';
import { signUpMetadata, type SignUpMetadata } from '@/lib/ad-click';
import { safeLocalStorage } from '@/lib/utils';

/**
 * What Clerk stores on an account that is created from this page. The ad click is added after
 * mount and captured here first, so a visitor whose ad leads straight to this page keeps it.
 */
function useSignUpMetadata(locale: string): SignUpMetadata {
	const [metadata, setMetadata] = useState<SignUpMetadata>({ locale });

	useEffect(() => {
		captureAdClick();
		setMetadata(signUpMetadata(locale, safeLocalStorage));
	}, [locale]);

	return metadata;
}

/**
 * Clerk's sign-in form. Path routing (catch-all route), so the ?redirect_url= of
 * auth().redirectToSignIn() wins and Clerk's sub-routes like /tasks resolve. The metadata is
 * passed on to sign-up when a new user is moved over.
 */
export function SignInForm({ locale }: { locale: string }) {
	const unsafeMetadata = useSignUpMetadata(locale);

	return (
		<SignIn
			path={signInPath(locale)}
			fallbackRedirectUrl={`/${locale}/dashboard/qr-codes`}
			signUpFallbackRedirectUrl={`/${locale}/signup-success`}
			unsafeMetadata={unsafeMetadata}
		/>
	);
}

/**
 * Clerk's sign-up form, the counterpart of the sign-in form: path routing for Clerk's sub-routes
 * (/continue, /verify-*), a ?redirect_url= carried over from sign-in still wins over the
 * fallbacks.
 */
export function SignUpForm({ locale }: { locale: string }) {
	const unsafeMetadata = useSignUpMetadata(locale);

	return (
		<SignUp
			path={signUpPath(locale)}
			fallbackRedirectUrl={`/${locale}/signup-success`}
			signInFallbackRedirectUrl={`/${locale}/dashboard/qr-codes`}
			unsafeMetadata={unsafeMetadata}
		/>
	);
}
