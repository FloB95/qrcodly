'use client';

import { useEffect } from 'react';
import { env } from '@/env';
import { rememberAdClick } from '@/lib/ad-click';
import { safeLocalStorage } from '@/lib/utils';

/**
 * Remembers the Google Ads click in the URL of the current page, so a sign-up and a Pro purchase
 * can be reported to Google Ads. Off unless NEXT_PUBLIC_GOOGLE_ADS_CLICK_TRACKING is "true". A
 * consent check goes in here, in front of rememberAdClick.
 */
export function captureAdClick(): void {
	if (env.NEXT_PUBLIC_GOOGLE_ADS_CLICK_TRACKING !== 'true') return;
	rememberAdClick(window.location.search, safeLocalStorage);
}

/** Captures the ad click of the page a visitor arrives on. */
export function AdClickCapture() {
	useEffect(captureAdClick, []);

	return null;
}
