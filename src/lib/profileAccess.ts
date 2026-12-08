// Who can open a therapist's profile page (/t/[slug]). Pure, so it's shared by the server
// load and unit tests.

export const PROFILE_VISIBILITIES = ['private', 'therapists', 'public'] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITIES)[number];

export function isProfileVisibility(value: string): value is ProfileVisibility {
	return (PROFILE_VISIBILITIES as readonly string[]).includes(value);
}

export type ProfileViewer = {
	isOwner: boolean;
	// the viewer has referralVisible on (is in the community)
	isCommunityMember: boolean;
};

export function canViewProfile(visibility: ProfileVisibility, viewer: ProfileViewer): boolean {
	if (viewer.isOwner) {
		return true;
	}
	if (visibility === 'public') {
		return true;
	}
	if (visibility === 'therapists') {
		return viewer.isCommunityMember;
	}
	return false;
}
