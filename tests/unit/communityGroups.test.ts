import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isActionFailure, isRedirect } from '@sveltejs/kit';

const { isCommunityMemberMock, groupCreateLimitMock, selectMock, transactionMock } = vi.hoisted(
	() => ({
		isCommunityMemberMock: vi.fn<(therapistId: string) => Promise<boolean>>(),
		groupCreateLimitMock: vi.fn<() => Promise<{ success: boolean }>>(),
		selectMock: vi.fn(),
		transactionMock: vi.fn()
	})
);

vi.mock('$lib/server/communityMembership', () => ({
	isCommunityMember: isCommunityMemberMock
}));

vi.mock('$lib/server/rateLimit', () => ({
	communityGroupCreateRatelimit: { limit: groupCreateLimitMock }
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
