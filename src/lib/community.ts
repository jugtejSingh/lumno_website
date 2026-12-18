// Community membership is therapistSettings.referralVisible: on = member (listed, and can open
// the Community tab), off = not a member. Shared by Settings, the join page and the server.

export const COMMUNITY_GUIDELINES: { title: string; body: string }[] = [
	{
		title: 'Never share anything that could identify a client',
		body: 'No names, initials, photos, workplaces, locations or unusual details. If you discuss a case, change or leave out anything that could point to a real person.'
	},
	{
		title: 'Be professional and kind',
		body: 'Disagree with ideas, not people. No harassment, discrimination or personal attacks.'
	},
	{
		title: 'Represent yourself honestly',
		body: 'Your profile should reflect your real qualifications, experience and the work you do.'
	},
	{
		title: 'No spam or hard selling',
		body: 'Share your work when it helps a colleague. Repeated promotion gets removed.'
	},
	{
		title: 'This is peer support, not supervision',
		body: "Advice here doesn't replace formal supervision, your professional body's guidance or emergency procedures."
	}
];

export type CommunityProfileField = 'bio' | 'tags';

export const COMMUNITY_PROFILE_FIELD_LABELS: Record<CommunityProfileField, string> = {
	bio: 'A bio',
	tags: 'At least one specialty'
};

// What's still missing before referralVisible can be on. Empty = can join.
export function missingCommunityFields(profile: {
	bio: string;
	tags: string[];
}): CommunityProfileField[] {
	const missing: CommunityProfileField[] = [];
	if (!profile.bio.trim()) {
		missing.push('bio');
	}
	if (profile.tags.length === 0) {
		missing.push('tags');
	}
	return missing;
}

// How long ago a post was made, as the feed and the media viewer show it: "Just now", "5m",
// "3h", "2d", then the date ("11 Dec") after a week.
export function formatPostTime(date: Date): string {
	const secondsAgo = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
	if (secondsAgo < 60) {
		return 'Just now';
	}
	const minutesAgo = Math.floor(secondsAgo / 60);
	if (minutesAgo < 60) {
		return `${minutesAgo}m`;
	}
	const hoursAgo = Math.floor(minutesAgo / 60);
	if (hoursAgo < 24) {
		return `${hoursAgo}h`;
	}
	const daysAgo = Math.floor(hoursAgo / 24);
	if (daysAgo < 7) {
		return `${daysAgo}d`;
	}
	return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function formatMemberCount(count: number): string {
	return `${count} ${count === 1 ? 'member' : 'members'}`;
}
