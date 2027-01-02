export type TClerkUserInfo = { email: string; firstName?: string };

export type TClerkUserPage = { limit: number; offset: number };

/** Keys to merge into a user's metadata; a null value removes its key */
export type TClerkUserMetadataUpdate = {
	unsafeMetadata?: Record<string, unknown>;
	privateMetadata?: Record<string, unknown>;
};
