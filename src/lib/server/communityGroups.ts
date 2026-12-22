import { randomBytes } from 'node:crypto';
import { and, asc, eq, inArray, isNull, like, or, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { communityGroup, communityGroupMember } from '$lib/server/db/community.schema';
import { isCommunityMember } from '$lib/server/communityMembership';
import { parsePostId } from '$lib/server/communityLikes';
import { canViewGroupContent, groupRole } from '$lib/server/community/permissions';
import {
	communityGroupCreateRatelimit,
	communityGroupMembershipRatelimit
} from '$lib/server/rateLimit';
import { isUniqueViolation } from '$lib/server/dbErrors';
import type {
	CommunityGroupDetail,
	CommunityGroupSummary,
	GroupMembershipStatus,
	GroupRole
} from '$lib/types/community';

// Community groups: directory queries, single-group lookup, and creation.
// Design: docs/community_groups_schema.md & docs/community_groups_plan.md.

export const GROUP_NAME_MIN = 3;
export const GROUP_NAME_MAX = 80;
export const GROUP_DESCRIPTION_MAX = 1000;
export const GROUP_RULES_MAX = 3000;
export const GROUP_TAGS_MAX = 5;
export const GROUP_TAG_MAX_LENGTH = 40;

const SLUG_BASE_MAX_LENGTH = 60;
const CREATE_SLUG_ATTEMPTS = 3;

export type CreateGroupInput = {
	name: unknown;
	description: unknown;
	rules?: unknown;
	tags?: unknown;
};

export type ValidatedGroupFields = {
	name: string;
	description: string;
	rules: string | null;
	tags: string[];
};

export type CreateGroupResult =
	| { ok: true; group: CommunityGroupDetail }
	| { ok: false; status: 400 | 403 | 429; message: string };

function refuseCreate(status: 400 | 403 | 429, message: string): CreateGroupResult {
	return { ok: false, status, message };
}

function containsNul(text: string): boolean {
	return text.includes('\u0000');
}

// Normalizes a group name into a URL-safe lowercase slug containing only [a-z0-9-].
export function slugifyGroupName(name: string): string {
	const cleaned = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, SLUG_BASE_MAX_LENGTH)
		.replace(/-+$/g, '');
	return cleaned === '' ? 'group' : cleaned;
}

export function pickAvailableSlug(baseSlug: string, existingSlugs: string[]): string {
	const taken = new Set(existingSlugs);
	if (!taken.has(baseSlug)) {
		return baseSlug;
	}
	let suffix = 2;
	while (taken.has(`${baseSlug}-${suffix}`)) {
		suffix += 1;
	}
	return `${baseSlug}-${suffix}`;
}

// Parses comma-separated or array tags: trims each entry, drops blanks and case-insensitive
// duplicates, and enforces GROUP_TAGS_MAX and GROUP_TAG_MAX_LENGTH.
export function parseGroupTags(
	rawTags: unknown
): { ok: true; tags: string[] } | { ok: false; message: string } {
	if (rawTags === undefined || rawTags === null || rawTags === '') {
		return { ok: true, tags: [] };
	}

	let rawList: string[];
	if (typeof rawTags === 'string') {
		rawList = rawTags.split(',');
	} else if (Array.isArray(rawTags) && rawTags.every((item) => typeof item === 'string')) {
		rawList = rawTags;
	} else {
		return { ok: false, message: 'Invalid tags format' };
	}

	const tags: string[] = [];
	const seenLower = new Set<string>();
	for (const entry of rawList) {
		if (containsNul(entry)) {
			return { ok: false, message: "Tags contain a character that can't be saved" };
		}
		const trimmed = entry.trim();
		if (trimmed === '') {
			continue;
		}
		if (trimmed.length > GROUP_TAG_MAX_LENGTH) {
			return {
				ok: false,
				message: `Each tag can be at most ${GROUP_TAG_MAX_LENGTH} characters`
			};
		}
		const lower = trimmed.toLowerCase();
		if (seenLower.has(lower)) {
			continue;
		}
		seenLower.add(lower);
		tags.push(trimmed);
		if (tags.length > GROUP_TAGS_MAX) {
			return { ok: false, message: `You can add up to ${GROUP_TAGS_MAX} tags` };
		}
	}

	return { ok: true, tags };
}

export function validateCreateGroupInput(
	input: CreateGroupInput
): { ok: true; fields: ValidatedGroupFields } | { ok: false; message: string } {
	if (typeof input.name !== 'string') {
		return {
			ok: false,
			message: `Group name must be ${GROUP_NAME_MIN} to ${GROUP_NAME_MAX} characters`
		};
	}
	if (containsNul(input.name)) {
		return { ok: false, message: "Group name contains a character that can't be saved" };
	}
	const name = input.name.trim();
	if (name.length < GROUP_NAME_MIN || name.length > GROUP_NAME_MAX) {
		return {
			ok: false,
			message: `Group name must be ${GROUP_NAME_MIN} to ${GROUP_NAME_MAX} characters`
		};
	}

	if (typeof input.description !== 'string') {
		return { ok: false, message: 'Write a short description for your group' };
	}
	if (containsNul(input.description)) {
		return { ok: false, message: "Description contains a character that can't be saved" };
	}
	const description = input.description.trim();
	if (description.length === 0) {
		return { ok: false, message: 'Write a short description for your group' };
	}
	if (description.length > GROUP_DESCRIPTION_MAX) {
		return {
			ok: false,
			message: `Description can be at most ${GROUP_DESCRIPTION_MAX} characters`
		};
	}

	let rules: string | null = null;
	if (input.rules !== undefined && input.rules !== null) {
		if (typeof input.rules !== 'string') {
			return { ok: false, message: `Rules can be at most ${GROUP_RULES_MAX} characters` };
		}
		if (containsNul(input.rules)) {
			return { ok: false, message: "Rules contain a character that can't be saved" };
		}
		const trimmedRules = input.rules.trim();
		if (trimmedRules.length > GROUP_RULES_MAX) {
			return { ok: false, message: `Rules can be at most ${GROUP_RULES_MAX} characters` };
		}
		rules = trimmedRules === '' ? null : trimmedRules;
	}

	const tagsResult = parseGroupTags(input.tags);
	if (!tagsResult.ok) {
		return tagsResult;
	}

	return {
		ok: true,
		fields: {
			name,
			description,
			rules,
			tags: tagsResult.tags
		}
	};
}

async function loadActiveMemberCounts(groupIds: number[]): Promise<Map<number, number>> {
	const counts = new Map<number, number>();
	if (groupIds.length === 0) {
		return counts;
	}

	const rows = await db
		.select({
			groupId: communityGroupMember.groupId,
			memberCount: sql<number>`count(*)::int`
		})
		.from(communityGroupMember)
		.where(
			and(
				inArray(communityGroupMember.groupId, groupIds),
				eq(communityGroupMember.status, 'active')
			)
		)
		.groupBy(communityGroupMember.groupId);

	for (const row of rows) {
		counts.set(row.groupId, row.memberCount);
	}
	return counts;
}

// Active groups the therapist has joined, sorted alphabetically for the sidebar card.
export async function listJoinedGroups(therapistId: string): Promise<CommunityGroupSummary[]> {
	const rows = await db
		.select({
			id: communityGroup.id,
			slug: communityGroup.slug,
			name: communityGroup.name,
			description: communityGroup.description,
			tags: communityGroup.tags,
			role: communityGroupMember.role,
			status: communityGroupMember.status
		})
		.from(communityGroupMember)
		.innerJoin(communityGroup, eq(communityGroup.id, communityGroupMember.groupId))
		.where(
			and(
				eq(communityGroupMember.therapistId, therapistId),
				eq(communityGroupMember.status, 'active'),
				isNull(communityGroup.deletedAt),
				isNull(communityGroup.hiddenAt)
			)
		)
		.orderBy(asc(communityGroup.name), asc(communityGroup.id));

	const counts = await loadActiveMemberCounts(rows.map((row) => row.id));
	return rows.map((row) => ({
		id: row.id,
		slug: row.slug,
		name: row.name,
		description: row.description,
		tags: row.tags,
		memberCount: counts.get(row.id) ?? 0,
		myStatus: row.status,
		myRole: row.role
	}));
}

// All visible groups split into groups the therapist has joined (`yourGroups`) and all other
// visible groups (`exploreGroups`) for the /community/groups directory page.
export async function listCommunityGroupsDirectory(therapistId: string): Promise<{
	yourGroups: CommunityGroupSummary[];
	exploreGroups: CommunityGroupSummary[];
}> {
	const rows = await db
		.select({
			id: communityGroup.id,
			slug: communityGroup.slug,
			name: communityGroup.name,
			description: communityGroup.description,
			tags: communityGroup.tags,
			myStatus: communityGroupMember.status,
			myRole: communityGroupMember.role
		})
		.from(communityGroup)
		.leftJoin(
			communityGroupMember,
			and(
				eq(communityGroupMember.groupId, communityGroup.id),
				eq(communityGroupMember.therapistId, therapistId)
			)
		)
		.where(and(isNull(communityGroup.deletedAt), isNull(communityGroup.hiddenAt)))
		.orderBy(asc(communityGroup.name), asc(communityGroup.id));

	const counts = await loadActiveMemberCounts(rows.map((row) => row.id));

	const yourGroups: CommunityGroupSummary[] = [];
	const exploreGroups: CommunityGroupSummary[] = [];
	for (const row of rows) {
		const summary: CommunityGroupSummary = {
			id: row.id,
			slug: row.slug,
			name: row.name,
			description: row.description,
			tags: row.tags,
			memberCount: counts.get(row.id) ?? 0,
			myStatus: row.myStatus ?? null,
			myRole: row.myRole ?? null
		};
		if (summary.myStatus === 'active') {
			yourGroups.push(summary);
		} else {
			exploreGroups.push(summary);
		}
	}

	exploreGroups.sort((a, b) => b.memberCount - a.memberCount || b.id - a.id);
	return { yourGroups, exploreGroups };
}

// Loads a single visible group by slug for /community/g/[slug], or null when missing, deleted,
// hidden, or when the viewer is not a community member.
export async function findGroupBySlug(
	therapistId: string,
	rawSlug: string
): Promise<CommunityGroupDetail | null> {
	const slug = rawSlug.trim();
	if (slug === '') {
		return null;
	}

	const [row] = await db
		.select({
			id: communityGroup.id,
			slug: communityGroup.slug,
			name: communityGroup.name,
			description: communityGroup.description,
			rules: communityGroup.rules,
			tags: communityGroup.tags,
			deletedAt: communityGroup.deletedAt,
			hiddenAt: communityGroup.hiddenAt,
			createdAt: communityGroup.createdAt
		})
		.from(communityGroup)
		.where(eq(communityGroup.slug, slug));

	if (!row || !(await canViewGroupContent(therapistId, row))) {
		return null;
	}

	const [membership, counts] = await Promise.all([
		groupRole(therapistId, row.id),
		loadActiveMemberCounts([row.id])
	]);

	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		description: row.description,
		rules: row.rules,
		tags: row.tags,
		memberCount: counts.get(row.id) ?? 0,
		myStatus: membership?.status ?? null,
		myRole: membership?.role ?? null,
		createdAt: row.createdAt
	};
}

// Creates a new public group and adds the creator as its active founder in one transaction.
export async function createGroup(
	therapistId: string,
	input: CreateGroupInput
): Promise<CreateGroupResult> {
	const isMember = await isCommunityMember(therapistId);
	if (!isMember) {
		return refuseCreate(403, 'Join the community first');
	}

	const validated = validateCreateGroupInput(input);
	if (!validated.ok) {
		return refuseCreate(400, validated.message);
	}
	const { fields } = validated;

	const { success: underRateLimit } = await communityGroupCreateRatelimit.limit(therapistId);
	if (!underRateLimit) {
		return refuseCreate(429, "You've created several groups recently. Please try again later.");
	}

	const baseSlug = slugifyGroupName(fields.name);

	for (let attempt = 0; attempt < CREATE_SLUG_ATTEMPTS; attempt++) {
		try {
			const created = await db.transaction(async (tx) => {
				let slug: string;
				if (attempt === 0) {
					const existing = await tx
						.select({ slug: communityGroup.slug })
						.from(communityGroup)
						.where(
							or(eq(communityGroup.slug, baseSlug), like(communityGroup.slug, `${baseSlug}-%`))
						);
					slug = pickAvailableSlug(
						baseSlug,
						existing.map((row) => row.slug)
					);
				} else {
					slug = `${baseSlug}-${randomBytes(3).toString('hex')}`;
				}

				const [groupRow] = await tx
					.insert(communityGroup)
					.values({
						slug,
						name: fields.name,
						description: fields.description,
						rules: fields.rules,
						tags: fields.tags,
						createdByTherapistId: therapistId
					})
					.returning({
						id: communityGroup.id,
						slug: communityGroup.slug,
						name: communityGroup.name,
						description: communityGroup.description,
						rules: communityGroup.rules,
						tags: communityGroup.tags,
						createdAt: communityGroup.createdAt
					});

				await tx.insert(communityGroupMember).values({
					groupId: groupRow.id,
					therapistId,
					role: 'founder',
					status: 'active'
				});

				return groupRow;
			});

			return {
				ok: true,
				group: {
					id: created.id,
					slug: created.slug,
					name: created.name,
					description: created.description,
					rules: created.rules,
					tags: created.tags,
					memberCount: 1,
					myStatus: 'active',
					myRole: 'founder',
					createdAt: created.createdAt
				}
			};
		} catch (err) {
			if (isUniqueViolation(err) && attempt < CREATE_SLUG_ATTEMPTS - 1) {
				continue;
			}
			throw err;
		}
	}

	throw new Error('Could not allocate a unique group slug');
}

export type GroupMembershipActionResult =
	| {
			ok: true;
			groupId: number;
			status: GroupMembershipStatus;
			role: GroupRole;
			memberCount: number;
	  }
	| { ok: false; status: 400 | 403 | 404 | 429; message: string };

function refuseMembership(
	status: 400 | 403 | 404 | 429,
	message: string
): GroupMembershipActionResult {
	return { ok: false, status, message };
}

async function checkMembershipPreconditions(
	therapistId: string,
	rawGroupId: string
): Promise<{ ok: true; groupId: number } | GroupMembershipActionResult> {
	const isMember = await isCommunityMember(therapistId);
	if (!isMember) {
		return refuseMembership(403, 'Join the community first');
	}

	const groupId = parsePostId(rawGroupId);
	if (groupId === null) {
		return refuseMembership(400, 'Invalid group id');
	}

	const { success: underRateLimit } = await communityGroupMembershipRatelimit.limit(therapistId);
	if (!underRateLimit) {
		return refuseMembership(
			429,
			"You're doing that too quickly. Please wait a minute and try again."
		);
	}

	return { ok: true, groupId };
}

type GroupTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function findVisibleGroupInTx(tx: GroupTx, groupId: number): Promise<boolean> {
	const [groupRow] = await tx
		.select({ id: communityGroup.id })
		.from(communityGroup)
		.where(
			and(
				eq(communityGroup.id, groupId),
				isNull(communityGroup.deletedAt),
				isNull(communityGroup.hiddenAt)
			)
		);
	return Boolean(groupRow);
}

async function findMembershipInTx(tx: GroupTx, groupId: number, therapistId: string) {
	const [row] = await tx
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

async function countActiveMembersInTx(tx: GroupTx, groupId: number): Promise<number> {
	const [countRow] = await tx
		.select({ memberCount: sql<number>`count(*)::int` })
		.from(communityGroupMember)
		.where(
			and(eq(communityGroupMember.groupId, groupId), eq(communityGroupMember.status, 'active'))
		);
	return countRow?.memberCount ?? 0;
}

// Joins a visible public group, or reactivates a `left`, `removed`, or `away` membership as a
// regular `member`. Refuses `banned` therapists (`403`). Safe to repeat if already `active`.
export async function joinGroup(
	therapistId: string,
	rawGroupId: string
): Promise<GroupMembershipActionResult> {
	const pre = await checkMembershipPreconditions(therapistId, rawGroupId);
	if (!('groupId' in pre)) {
		return pre;
	}
	const { groupId } = pre;

	return db.transaction(async (tx) => {
		if (!(await findVisibleGroupInTx(tx, groupId))) {
			return refuseMembership(404, 'Group not found');
		}

		const existing = await findMembershipInTx(tx, groupId, therapistId);
		if (existing?.status === 'banned') {
			return refuseMembership(403, "You've been banned from this group");
		}

		let role: GroupRole = 'member';
		if (!existing) {
			await tx.insert(communityGroupMember).values({
				groupId,
				therapistId,
				role: 'member',
				status: 'active'
			});
		} else if (existing.status === 'active') {
			role = existing.role;
		} else {
			const now = new Date();
			await tx
				.update(communityGroupMember)
				.set({ status: 'active', role: 'member', joinedAt: now, updatedAt: now })
				.where(
					and(
						eq(communityGroupMember.groupId, groupId),
						eq(communityGroupMember.therapistId, therapistId)
					)
				);
		}

		return {
			ok: true,
			groupId,
			status: 'active',
			role,
			memberCount: await countActiveMembersInTx(tx, groupId)
		};
	});
}

// Leaves a visible group (`status = 'left'`, `role = 'member'`). Refuses the current `founder`
// until they hand over the role first. Posts and comments in the group stay visible.
export async function leaveGroup(
	therapistId: string,
	rawGroupId: string
): Promise<GroupMembershipActionResult> {
	const pre = await checkMembershipPreconditions(therapistId, rawGroupId);
	if (!('groupId' in pre)) {
		return pre;
	}
	const { groupId } = pre;

	return db.transaction(async (tx) => {
		if (!(await findVisibleGroupInTx(tx, groupId))) {
			return refuseMembership(404, 'Group not found');
		}

		const existing = await findMembershipInTx(tx, groupId, therapistId);
		if (existing?.status === 'active') {
			if (existing.role === 'founder') {
				return refuseMembership(400, 'Hand over the founder role before leaving this group');
			}
			await tx
				.update(communityGroupMember)
				.set({ status: 'left', role: 'member', updatedAt: new Date() })
				.where(
					and(
						eq(communityGroupMember.groupId, groupId),
						eq(communityGroupMember.therapistId, therapistId)
					)
				);
		} else if (existing?.status !== 'left') {
			return refuseMembership(400, "You aren't a member of this group");
		}

		return {
			ok: true,
			groupId,
			status: 'left',
			role: 'member',
			memberCount: await countActiveMembersInTx(tx, groupId)
		};
	});
}

export type UpdateGroupInfoResult =
	| {
			ok: true;
			group: {
				id: number;
				slug: string;
				name: string;
				description: string;
				rules: string | null;
				tags: string[];
			};
	  }
	| { ok: false; status: 400 | 403 | 404; message: string };

function refuseUpdateGroupInfo(status: 400 | 403 | 404, message: string): UpdateGroupInfoResult {
	return { ok: false, status, message };
}

// Lets the founder or an active admin change a group's name, description, rules and tags.
// The slug is never touched, so existing links keep working.
export async function updateGroupInfo(
	therapistId: string,
	rawGroupId: string,
	input: CreateGroupInput
): Promise<UpdateGroupInfoResult> {
	const groupId = parsePostId(rawGroupId);
	if (groupId === null) {
		return refuseUpdateGroupInfo(400, 'Invalid group id');
	}

	const validated = validateCreateGroupInput(input);
	if (!validated.ok) {
		return refuseUpdateGroupInfo(400, validated.message);
	}
	const { fields } = validated;

	return db.transaction(async (tx) => {
		if (!(await findVisibleGroupInTx(tx, groupId))) {
			return refuseUpdateGroupInfo(404, 'Group not found');
		}

		const membership = await findMembershipInTx(tx, groupId, therapistId);
		const isActive = membership?.status === 'active';
		const canEdit = membership?.role === 'founder' || membership?.role === 'admin';
		if (!isActive || !canEdit) {
			return refuseUpdateGroupInfo(403, "Only the group's founder and admins can edit it");
		}

		const [saved] = await tx
			.update(communityGroup)
			.set({
				name: fields.name,
				description: fields.description,
				rules: fields.rules,
				tags: fields.tags,
				updatedAt: new Date()
			})
			.where(eq(communityGroup.id, groupId))
			.returning({
				id: communityGroup.id,
				slug: communityGroup.slug,
				name: communityGroup.name,
				description: communityGroup.description,
				rules: communityGroup.rules,
				tags: communityGroup.tags
			});

		return { ok: true, group: saved };
	});
}

export type DeleteGroupResult =
	| { ok: true }
	| { ok: false; status: 400 | 403 | 404; message: string };

function refuseDeleteGroup(status: 400 | 403 | 404, message: string): DeleteGroupResult {
	return { ok: false, status, message };
}

// Soft-deletes a group: only sets deletedAt, so memberships, posts and media stay in place.
// Existing queries already hide groups that have deletedAt set.
export async function deleteGroup(
	therapistId: string,
	rawGroupId: string
): Promise<DeleteGroupResult> {
	const groupId = parsePostId(rawGroupId);
	if (groupId === null) {
		return refuseDeleteGroup(400, 'Invalid group id');
	}

	return db.transaction(async (tx) => {
		if (!(await findVisibleGroupInTx(tx, groupId))) {
			return refuseDeleteGroup(404, 'Group not found');
		}

		const membership = await findMembershipInTx(tx, groupId, therapistId);
		const isActive = membership?.status === 'active';
		const isFounder = membership?.role === 'founder';
		if (!isActive || !isFounder) {
			return refuseDeleteGroup(403, "Only the group's founder can delete it");
		}

		const now = new Date();
		await tx
			.update(communityGroup)
			.set({ deletedAt: now, updatedAt: now })
			.where(eq(communityGroup.id, groupId));

		return { ok: true };
	});
}

export type GroupForPostingResult =
	| { ok: true; group: { id: number; slug: string; name: string } }
	| { ok: false; status: 400 | 403; message: string };

function refuseGroupForPosting(status: 400 | 403, message: string): GroupForPostingResult {
	return { ok: false, status, message };
}

// Checks a viewer may post in the group named by a request's `groupId` (a number or numeric
// string): 400 when it isn't a positive whole number, 403 when the group is missing, deleted or
// hidden, or the viewer isn't an `active` member (same message, so it doesn't reveal which).
// Used by POST /community/posts.
export async function findGroupForPosting(
	therapistId: string,
	rawGroupId: unknown
): Promise<GroupForPostingResult> {
	let groupIdText = '';
	if (typeof rawGroupId === 'number') {
		groupIdText = String(rawGroupId);
	} else if (typeof rawGroupId === 'string') {
		groupIdText = rawGroupId.trim();
	}
	const groupId = parsePostId(groupIdText);
	if (groupId === null) {
		return refuseGroupForPosting(400, 'Invalid group');
	}

	const [group] = await db
		.select({
			id: communityGroup.id,
			slug: communityGroup.slug,
			name: communityGroup.name,
			deletedAt: communityGroup.deletedAt,
			hiddenAt: communityGroup.hiddenAt
		})
		.from(communityGroup)
		.where(eq(communityGroup.id, groupId));
	const joinMessage = 'Join this group to post in it';
	if (!group || group.deletedAt !== null || group.hiddenAt !== null) {
		return refuseGroupForPosting(403, joinMessage);
	}

	const membership = await groupRole(therapistId, group.id);
	if (membership === null || membership.status !== 'active') {
		return refuseGroupForPosting(403, joinMessage);
	}

	return { ok: true, group: { id: group.id, slug: group.slug, name: group.name } };
}
