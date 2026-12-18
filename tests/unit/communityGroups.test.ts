import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isActionFailure, isRedirect } from '@sveltejs/kit';

const {
	isCommunityMemberMock,
	groupCreateLimitMock,
	groupMembershipLimitMock,
	selectMock,
	transactionMock
} = vi.hoisted(() => ({
	isCommunityMemberMock: vi.fn<(therapistId: string) => Promise<boolean>>(),
	groupCreateLimitMock: vi.fn<() => Promise<{ success: boolean }>>(),
	groupMembershipLimitMock: vi.fn<() => Promise<{ success: boolean }>>(),
	selectMock: vi.fn(),
	transactionMock: vi.fn()
}));

vi.mock('$lib/server/communityMembership', () => ({
	isCommunityMember: isCommunityMemberMock
}));

vi.mock('$lib/server/rateLimit', () => ({
	communityGroupCreateRatelimit: { limit: groupCreateLimitMock },
	communityGroupMembershipRatelimit: { limit: groupMembershipLimitMock }
}));

vi.mock('$lib/server/db', () => ({
	db: {
		select: selectMock,
		transaction: transactionMock
	}
}));

const {
	createGroup,
	findGroupBySlug,
	joinGroup,
	leaveGroup,
	listCommunityGroupsDirectory,
	listJoinedGroups,
	parseGroupTags,
	pickAvailableSlug,
	slugifyGroupName,
	validateCreateGroupInput,
	GROUP_DESCRIPTION_MAX,
	GROUP_NAME_MAX,
	GROUP_RULES_MAX
} = await import('../../src/lib/server/communityGroups');
const groupsPage = await import('../../src/routes/(app)/community/groups/+page.server');
const groupDetailPage = await import('../../src/routes/(app)/community/g/[slug]/+page.server');

function makeCreateGroupEvent(
	therapistId: string,
	fields: Record<string, string | undefined>
): Parameters<typeof groupsPage.actions.createGroup>[0] {
	const form = new FormData();
	for (const [key, value] of Object.entries(fields)) {
		if (value !== undefined) {
			form.set(key, value);
		}
	}
	const request = new Request('http://localhost/community/groups?/createGroup', {
		method: 'POST',
		body: form
	});
	return { locals: { therapistId }, request } as unknown as Parameters<
		typeof groupsPage.actions.createGroup
	>[0];
}

beforeEach(() => {
	vi.clearAllMocks();
	isCommunityMemberMock.mockResolvedValue(true);
	groupCreateLimitMock.mockResolvedValue({ success: true });
	groupMembershipLimitMock.mockResolvedValue({ success: true });
});

describe('slugifyGroupName & pickAvailableSlug', () => {
	it('normalizes group names into URL slugs and falls back to group when empty', () => {
		expect(slugifyGroupName('CBT Practitioners!')).toBe('cbt-practitioners');
		expect(slugifyGroupName('  Grief & Loss Circle  ')).toBe('grief-loss-circle');
		expect(slugifyGroupName('🌱✨')).toBe('group');
	});

	it('picks the next free numbered suffix when base slug is taken', () => {
		expect(pickAvailableSlug('cbt', [])).toBe('cbt');
		expect(pickAvailableSlug('cbt', ['cbt'])).toBe('cbt-2');
		expect(pickAvailableSlug('cbt', ['cbt', 'cbt-2', 'cbt-3'])).toBe('cbt-4');
	});
});

describe('parseGroupTags & validateCreateGroupInput', () => {
	it('trims tags, drops empty entries and case-insensitive duplicates, and caps at 5', () => {
		expect(parseGroupTags('  CBT , cbt , Trauma , , EMDR ')).toEqual({
			ok: true,
			tags: ['CBT', 'Trauma', 'EMDR']
		});
		expect(parseGroupTags('a, b, c, d, e, f')).toEqual({
			ok: false,
			message: 'You can add up to 5 tags'
		});
		expect(parseGroupTags(['ok', 'bad\u0000tag'])).toEqual({
			ok: false,
			message: "Tags contain a character that can't be saved"
		});
	});

	it('validates name, description, rules, and NUL characters', () => {
		expect(validateCreateGroupInput({ name: 'ab', description: 'Valid' })).toEqual({
			ok: false,
			message: 'Group name must be 3 to 80 characters'
		});
		expect(
			validateCreateGroupInput({
				name: 'a'.repeat(GROUP_NAME_MAX + 1),
				description: 'Valid'
			})
		).toEqual({
			ok: false,
			message: 'Group name must be 3 to 80 characters'
		});
		expect(validateCreateGroupInput({ name: 'Valid Name', description: '   ' })).toEqual({
			ok: false,
			message: 'Write a short description for your group'
		});
		expect(
			validateCreateGroupInput({
				name: 'Valid Name',
				description: 'x'.repeat(GROUP_DESCRIPTION_MAX + 1)
			})
		).toEqual({
			ok: false,
			message: 'Description can be at most 1000 characters'
		});
		expect(
			validateCreateGroupInput({
				name: 'Valid Name',
				description: 'About',
				rules: 'x'.repeat(GROUP_RULES_MAX + 1)
			})
		).toEqual({
			ok: false,
			message: 'Rules can be at most 3000 characters'
		});
		expect(
			validateCreateGroupInput({
				name: 'Valid Name',
				description: 'About\u0000text'
			})
		).toEqual({
			ok: false,
			message: "Description contains a character that can't be saved"
		});
	});
});

describe('createGroup', () => {
	it('returns 403 for a non-member before touching rate limit or database', async () => {
		isCommunityMemberMock.mockResolvedValueOnce(false);

		const result = await createGroup('therapist-1', {
			name: 'CBT Circle',
			description: 'A peer space'
		});

		expect(result).toEqual({ ok: false, status: 403, message: 'Join the community first' });
		expect(groupCreateLimitMock).not.toHaveBeenCalled();
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('returns 429 when rate-limited', async () => {
		groupCreateLimitMock.mockResolvedValueOnce({ success: false });

		const result = await createGroup('therapist-1', {
			name: 'CBT Circle',
			description: 'A peer space'
		});

		expect(result).toEqual({
			ok: false,
			status: 429,
			message: "You've created several groups recently. Please try again later."
		});
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('inserts the group and founder membership in one transaction with a unique slug', async () => {
		const createdAt = new Date('2026-12-18T18:00:00.000Z');
		let insertedGroupValues: Record<string, unknown> | null = null;
		let insertedMemberValues: Record<string, unknown> | null = null;

		transactionMock.mockImplementationOnce(async (fn: (tx: unknown) => Promise<unknown>) => {
			let insertStep = 0;
			const tx = {
				select: () => ({
					from: () => ({
						where: async () => [{ slug: 'cbt-circle' }]
					})
				}),
				insert: () => ({
					values: (vals: Record<string, unknown>) => {
						insertStep += 1;
						if (insertStep === 1) {
							insertedGroupValues = vals;
							return {
								returning: async () => [
									{
										id: 14,
										slug: vals.slug,
										name: vals.name,
										description: vals.description,
										rules: vals.rules,
										tags: vals.tags,
										createdAt
									}
								]
							};
						}
						insertedMemberValues = vals;
						return Promise.resolve();
					}
				})
			};
			return fn(tx);
		});

		const result = await createGroup('therapist-1', {
			name: '  CBT Circle  ',
			description: '  Peer consultation  ',
			rules: '   ',
			tags: 'CBT, cbt, Supervision'
		});

		expect(insertedGroupValues).toEqual({
			slug: 'cbt-circle-2',
			name: 'CBT Circle',
			description: 'Peer consultation',
			rules: null,
			tags: ['CBT', 'Supervision'],
			createdByTherapistId: 'therapist-1'
		});
		expect(insertedMemberValues).toEqual({
			groupId: 14,
			therapistId: 'therapist-1',
			role: 'founder',
			status: 'active'
		});
		expect(result).toEqual({
			ok: true,
			group: {
				id: 14,
				slug: 'cbt-circle-2',
				name: 'CBT Circle',
				description: 'Peer consultation',
				rules: null,
				tags: ['CBT', 'Supervision'],
				memberCount: 1,
				myStatus: 'active',
				myRole: 'founder',
				createdAt
			}
		});
	});
});

describe('group queries', () => {
	it('lists joined groups with active member counts', async () => {
		selectMock
			.mockReturnValueOnce({
				from: () => ({
					innerJoin: () => ({
						where: () => ({
							orderBy: async () => [
								{
									id: 3,
									slug: 'pune-therapists',
									name: 'Pune Therapists',
									description: 'Local peers',
									tags: ['Pune'],
									role: 'member',
									status: 'active'
								}
							]
						})
					})
				})
			})
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						groupBy: async () => [{ groupId: 3, memberCount: 12 }]
					})
				})
			});

		const groups = await listJoinedGroups('therapist-1');
		expect(groups).toEqual([
			{
				id: 3,
				slug: 'pune-therapists',
				name: 'Pune Therapists',
				description: 'Local peers',
				tags: ['Pune'],
				memberCount: 12,
				myStatus: 'active',
				myRole: 'member'
			}
		]);
	});

	it('splits directory into yourGroups and exploreGroups sorted by popularity', async () => {
		selectMock
			.mockReturnValueOnce({
				from: () => ({
					leftJoin: () => ({
						where: () => ({
							orderBy: async () => [
								{
									id: 1,
									slug: 'a-joined',
									name: 'A Joined',
									description: 'Mine',
									tags: [],
									myStatus: 'active',
									myRole: 'founder'
								},
								{
									id: 2,
									slug: 'b-small',
									name: 'B Small',
									description: 'Small',
									tags: [],
									myStatus: null,
									myRole: null
								},
								{
									id: 3,
									slug: 'c-large',
									name: 'C Large',
									description: 'Large',
									tags: ['CBT'],
									myStatus: 'left',
									myRole: 'member'
								}
							]
						})
					})
				})
			})
			.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						groupBy: async () => [
							{ groupId: 1, memberCount: 4 },
							{ groupId: 2, memberCount: 2 },
							{ groupId: 3, memberCount: 20 }
						]
					})
				})
			});

		const directory = await listCommunityGroupsDirectory('therapist-1');
		expect(directory.yourGroups.map((g) => g.slug)).toEqual(['a-joined']);
		expect(directory.exploreGroups.map((g) => g.slug)).toEqual(['c-large', 'b-small']);
	});

	it('hides deleted or hidden groups in findGroupBySlug', async () => {
		selectMock.mockReturnValueOnce({
			from: () => ({
				where: async () => [
					{
						id: 9,
						slug: 'deleted-group',
						name: 'Deleted',
						description: 'Gone',
						rules: null,
						tags: [],
						deletedAt: new Date(),
						hiddenAt: null,
						createdAt: new Date()
					}
				]
			})
		});

		expect(await findGroupBySlug('therapist-1', 'deleted-group')).toBeNull();
	});
});

describe('/community/groups createGroup action & /community/g/[slug] load', () => {
	it('returns fail(400) with field values preserved on validation error', async () => {
		const result = await groupsPage.actions.createGroup(
			makeCreateGroupEvent('therapist-1', {
				name: 'Hi',
				description: 'Short',
				rules: 'Be kind',
				tags: 'CBT'
			})
		);

		expect(isActionFailure(result)).toBe(true);
		if (isActionFailure(result)) {
			expect(result.status).toBe(400);
			expect(result.data).toEqual({
				createGroupError: 'Group name must be 3 to 80 characters',
				values: {
					name: 'Hi',
					description: 'Short',
					rules: 'Be kind',
					tags: 'CBT'
				}
			});
		}
	});

	it('redirects 303 to /community/g/<slug> on successful group creation', async () => {
		const createdAt = new Date('2026-12-18T18:00:00.000Z');
		transactionMock.mockImplementationOnce(async (fn: (tx: unknown) => Promise<unknown>) => {
			let insertStep = 0;
			const tx = {
				select: () => ({
					from: () => ({
						where: async () => []
					})
				}),
				insert: () => ({
					values: (vals: Record<string, unknown>) => {
						insertStep += 1;
						if (insertStep === 1) {
							return {
								returning: async () => [
									{
										id: 21,
										slug: vals.slug,
										name: vals.name,
										description: vals.description,
										rules: vals.rules,
										tags: vals.tags,
										createdAt
									}
								]
							};
						}
						return Promise.resolve();
					}
				})
			};
			return fn(tx);
		});

		let thrown: unknown = null;
		try {
			await groupsPage.actions.createGroup(
				makeCreateGroupEvent('therapist-1', {
					name: 'Trauma Peer Group',
					description: 'Case discussions'
				})
			);
		} catch (err) {
			thrown = err;
		}

		expect(isRedirect(thrown)).toBe(true);
		if (isRedirect(thrown)) {
			expect(thrown.status).toBe(303);
			expect(thrown.location).toBe('/community/g/trauma-peer-group');
		}
	});

	it('throws 404 when /community/g/[slug] cannot find the group', async () => {
		selectMock.mockReturnValueOnce({
			from: () => ({
				where: async () => []
			})
		});

		await expect(
			groupDetailPage.load({
				parent: async () => ({}),
				locals: { therapistId: 'therapist-1' },
				params: { slug: 'missing' }
			} as unknown as Parameters<typeof groupDetailPage.load>[0])
		).rejects.toMatchObject({ status: 404 });
	});
});

type MembershipTxConfig = {
	groupExists?: boolean;
	existing?: {
		role: 'founder' | 'admin' | 'member';
		status: 'active' | 'left' | 'away' | 'removed' | 'banned';
	} | null;
	memberCountAfter?: number;
};

function mockMembershipTransaction(config: MembershipTxConfig) {
	const writes: { kind: 'insert' | 'update'; values: Record<string, unknown> }[] = [];
	transactionMock.mockImplementationOnce(async (fn: (tx: unknown) => Promise<unknown>) => {
		let selectStep = 0;
		const tx = {
			select: () => ({
				from: () => ({
					where: async () => {
						selectStep += 1;
						if (selectStep === 1) {
							return config.groupExists === false ? [] : [{ id: 10 }];
						}
						if (selectStep === 2) {
							return config.existing ? [config.existing] : [];
						}
						return [{ memberCount: config.memberCountAfter ?? 0 }];
					}
				})
			}),
			insert: () => ({
				values: async (vals: Record<string, unknown>) => {
					writes.push({ kind: 'insert', values: vals });
				}
			}),
			update: () => ({
				set: (vals: Record<string, unknown>) => ({
					where: async () => {
						writes.push({ kind: 'update', values: vals });
					}
				})
			})
		};
		return fn(tx);
	});
	return writes;
}

function makeGroupMembershipActionEvent(therapistId: string, groupId?: string) {
	const form = new FormData();
	if (groupId !== undefined) {
		form.set('groupId', groupId);
	}
	const request = new Request('http://localhost/community/g/test', {
		method: 'POST',
		body: form
	});
	return { locals: { therapistId }, request };
}

describe('joinGroup & leaveGroup', () => {
	it('returns 403 for non-members and 400 for invalid group ids', async () => {
		isCommunityMemberMock.mockResolvedValueOnce(false);
		expect(await joinGroup('therapist-1', '10')).toEqual({
			ok: false,
			status: 403,
			message: 'Join the community first'
		});
		expect(await leaveGroup('therapist-1', 'abc')).toEqual({
			ok: false,
			status: 400,
			message: 'Invalid group id'
		});
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('returns 429 when membership rate limit is exceeded', async () => {
		groupMembershipLimitMock.mockResolvedValueOnce({ success: false });

		const result = await joinGroup('therapist-1', '10');
		expect(result).toEqual({
			ok: false,
			status: 429,
			message: "You're doing that too quickly. Please wait a minute and try again."
		});
		expect(transactionMock).not.toHaveBeenCalled();
	});

	it('returns 404 when the group is missing, deleted, or hidden', async () => {
		mockMembershipTransaction({ groupExists: false });
		expect(await joinGroup('therapist-1', '10')).toEqual({
			ok: false,
			status: 404,
			message: 'Group not found'
		});

		mockMembershipTransaction({ groupExists: false });
		expect(await leaveGroup('therapist-1', '10')).toEqual({
			ok: false,
			status: 404,
			message: 'Group not found'
		});
	});

	it('refuses banned users when trying to join', async () => {
		const writes = mockMembershipTransaction({
			existing: { role: 'member', status: 'banned' }
		});

		const result = await joinGroup('therapist-1', '10');
		expect(result).toEqual({
			ok: false,
			status: 403,
			message: "You've been banned from this group"
		});
		expect(writes).toHaveLength(0);
	});

	it('inserts active member on first join and reactivates left/removed rows as member', async () => {
		const firstWrites = mockMembershipTransaction({ existing: null, memberCountAfter: 5 });
		expect(await joinGroup('therapist-1', '10')).toEqual({
			ok: true,
			groupId: 10,
			status: 'active',
			role: 'member',
			memberCount: 5
		});
		expect(firstWrites[0]).toEqual({
			kind: 'insert',
			values: { groupId: 10, therapistId: 'therapist-1', role: 'member', status: 'active' }
		});

		const rejoinWrites = mockMembershipTransaction({
			existing: { role: 'member', status: 'left' },
			memberCountAfter: 6
		});
		expect(await joinGroup('therapist-1', '10')).toEqual({
			ok: true,
			groupId: 10,
			status: 'active',
			role: 'member',
			memberCount: 6
		});
		expect(rejoinWrites[0].kind).toBe('update');
		expect(rejoinWrites[0].values).toMatchObject({ status: 'active', role: 'member' });
	});

	it('is idempotent when joining a group you are already active in, keeping your role', async () => {
		const writes = mockMembershipTransaction({
			existing: { role: 'founder', status: 'active' },
			memberCountAfter: 4
		});

		expect(await joinGroup('therapist-1', '10')).toEqual({
			ok: true,
			groupId: 10,
			status: 'active',
			role: 'founder',
			memberCount: 4
		});
		expect(writes).toHaveLength(0);
	});

	it('refuses a founder trying to leave before handing over the role', async () => {
		const writes = mockMembershipTransaction({
			existing: { role: 'founder', status: 'active' }
		});

		expect(await leaveGroup('therapist-1', '10')).toEqual({
			ok: false,
			status: 400,
			message: 'Hand over the founder role before leaving this group'
		});
		expect(writes).toHaveLength(0);
	});

	it('sets left and resets role to member when an admin or member leaves', async () => {
		const writes = mockMembershipTransaction({
			existing: { role: 'admin', status: 'active' },
			memberCountAfter: 3
		});

		expect(await leaveGroup('therapist-1', '10')).toEqual({
			ok: true,
			groupId: 10,
			status: 'left',
			role: 'member',
			memberCount: 3
		});
		expect(writes[0].kind).toBe('update');
		expect(writes[0].values).toMatchObject({ status: 'left', role: 'member' });
	});

	it('refuses leaving when never a member or banned, and is idempotent when already left', async () => {
		mockMembershipTransaction({ existing: null });
		expect(await leaveGroup('therapist-1', '10')).toEqual({
			ok: false,
			status: 400,
			message: "You aren't a member of this group"
		});

		const writes = mockMembershipTransaction({
			existing: { role: 'member', status: 'left' },
			memberCountAfter: 2
		});
		expect(await leaveGroup('therapist-1', '10')).toEqual({
			ok: true,
			groupId: 10,
			status: 'left',
			role: 'member',
			memberCount: 2
		});
		expect(writes).toHaveLength(0);
	});

	it('wires joinGroup and leaveGroup form actions on both routes', async () => {
		mockMembershipTransaction({ existing: null, memberCountAfter: 8 });
		const dirJoinResult = await groupsPage.actions.joinGroup(
			makeGroupMembershipActionEvent('therapist-1', '10') as unknown as Parameters<
				typeof groupsPage.actions.joinGroup
			>[0]
		);
		expect(dirJoinResult).toEqual({
			joinedGroup: { groupId: 10, status: 'active', role: 'member', memberCount: 8 }
		});

		mockMembershipTransaction({
			existing: { role: 'founder', status: 'active' }
		});
		const detailLeaveFail = await groupDetailPage.actions.leaveGroup(
			makeGroupMembershipActionEvent('therapist-1', '10') as unknown as Parameters<
				typeof groupDetailPage.actions.leaveGroup
			>[0]
		);
		expect(isActionFailure(detailLeaveFail)).toBe(true);
		if (isActionFailure(detailLeaveFail)) {
			expect(detailLeaveFail.status).toBe(400);
			expect(detailLeaveFail.data).toEqual({
				groupMessage: 'Hand over the founder role before leaving this group'
			});
		}
	});
});
