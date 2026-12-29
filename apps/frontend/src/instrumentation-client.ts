'use client';

// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from '@sentry/nextjs';
import { env } from './env';

// Pages reached by a scan (/u/<code>: hosted pages, disabled or blocked notices) belong to our
// customers' visitors: no session replay or tracing there.
const isScanPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/u/');

/**
 * Scripts that do not belong to the app but throw inside its pages: browser extensions, and a
 * fetch hook injected as `executors/<n>.js` that fails after every request the page makes.
 * Matched by Sentry against the script that threw, before it rewrites every frame to `app:///…`.
 */
const FOREIGN_SCRIPTS = [/^(chrome|moz|safari|safari-web)-extension:\/\//, /\/executors\/\d+\.js/];

Sentry.init({
	enabled: process.env.NODE_ENV === 'production' && !isScanPage,
	dsn: env.NEXT_PUBLIC_SENTRY_DSN,
	environment: env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,

	// Add optional integrations for additional features
	integrations: [Sentry.replayIntegration()],

	// Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
	tracesSampleRate: 1,

	// Define how likely Replay events are sampled.
	// This sets the sample rate to be 10%. You may want this to be 100% while
	// in development and sample at a lower rate in production
	replaysSessionSampleRate: 0.1,

	// Define how likely Replay events are sampled when an error occurs.
	replaysOnErrorSampleRate: 1.0,

	// Setting this option to true will print useful information to the console while you're setting up Sentry.
	debug: false,

	denyUrls: FOREIGN_SCRIPTS,

	// Filter out errors caused by browser extensions and third-party scripts
	beforeSend(event) {
		const errorMessage = event.exception?.values?.[0]?.value || '';

		// Filter out DOM manipulation errors caused by browser extensions
		// (Grammarly, translation tools, ad blockers, etc.)
		if (
			errorMessage.includes("Failed to execute 'removeChild' on 'Node'") ||
			errorMessage.includes("Failed to execute 'insertBefore' on 'Node'") ||
			errorMessage.includes("Failed to execute 'appendChild' on 'Node'") ||
			errorMessage.includes('The node to be removed is not a child of this node')
		) {
			return null;
		}

		return event;
	},
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
