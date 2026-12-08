import { describe, it, expect } from 'vitest';
import { canViewProfile, isProfileVisibility } from '../../src/lib/profileAccess';

const owner = { isOwner: true, isCommunityMember: false };
const member = { isOwner: false, isCommunityMember: true };
const anyone = { isOwner: false, isCommunityMember: false };

describe('canViewProfile', () => {
	it('lets the owner see their page whatever the setting', () => {
		expect(canViewProfile('private', owner)).toBe(true);
		expect(canViewProfile('therapists', owner)).toBe(true);
		expect(canViewProfile('public', owner)).toBe(true);
	});

	it('private: nobody else', () => {
		expect(canViewProfile('private', member)).toBe(false);
		expect(canViewProfile('private', anyone)).toBe(false);
	});

	it('therapists: community members only', () => {
		expect(canViewProfile('therapists', member)).toBe(true);
		expect(canViewProfile('therapists', anyone)).toBe(false);
	});

	it('public: everyone, logged out included', () => {
		expect(canViewProfile('public', member)).toBe(true);
		expect(canViewProfile('public', anyone)).toBe(true);
	});
});

describe('isProfileVisibility', () => {
	it('accepts only the three settings', () => {
		expect(isProfileVisibility('private')).toBe(true);
		expect(isProfileVisibility('therapists')).toBe(true);
		expect(isProfileVisibility('public')).toBe(true);
		expect(isProfileVisibility('')).toBe(false);
		expect(isProfileVisibility('everyone')).toBe(false);
	});
});
