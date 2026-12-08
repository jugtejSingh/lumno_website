import { describe, it, expect } from 'vitest';
import { missingCommunityFields } from '../../src/lib/community';

describe('missingCommunityFields', () => {
	it('needs a bio and at least one specialty', () => {
		expect(missingCommunityFields({ bio: '', tags: [] })).toEqual(['bio', 'tags']);
		expect(missingCommunityFields({ bio: '   ', tags: ['Anxiety'] })).toEqual(['bio']);
		expect(missingCommunityFields({ bio: 'I work with adults.', tags: [] })).toEqual(['tags']);
	});

	it('is empty once both are set', () => {
		expect(missingCommunityFields({ bio: 'I work with adults.', tags: ['Anxiety'] })).toEqual([]);
	});
});
