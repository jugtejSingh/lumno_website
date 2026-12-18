import { and, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { communityGroupMember } from '$lib/server/db/community.schema';
import { isCommunityMember } from '$lib/server/communityMembership';
import type { GroupMembershipStatus, GroupRole } from '$lib/types/community';

export type GroupMembershipInfo = {
	role: GroupRole;
	status: GroupMembershipStatus;
};

// Returns the therapist's membership row for a group, or null if they have never joined.
export async function groupRole(
	therapistId: string,
	groupId: number
): Promise<GroupMembershipInfo | null> {
	const [row] = await db
		.select({
			role: communityGroupMember.role,
			status: communityGroupMember.status
		})
		.from(communityGroupMember)
		.where(
			and(
				eq(communityGroupMember.groupId, groupId),
				eq(communityGroupMember.therapistId, therapistId)
			)
		);
	return row ?? null;
}

// True when the viewer is a community member and the group has not been deleted or hidden.
// Public-only for v1: every community member can view any non-deleted, non-hidden group.
export async function canViewGroupContent(
	therapistId: string,
	group: { deletedAt: Date | null; hiddenAt: Date | null }
): Promise<boolean> {
	if (group.deletedAt !== null || group.hiddenAt !== null) {
		return false;
	}
	return isCommunityMember(therapistId);
}
