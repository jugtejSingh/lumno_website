import { describe, it, expect } from 'vitest';
import { normalizeEmail } from '../../src/lib/normalizeEmail';

describe('normalizeEmail', () => {
	it('lowercases every letter', () => {
		expect(normalizeEmail('Sam.Client@Gmail.COM')).toBe('sam.client@gmail.com');
	});

	it('trims surrounding spaces', () => {
		expect(normalizeEmail('  sam@gmail.com  ')).toBe('sam@gmail.com');
	});

	it('leaves an already normal email unchanged', () => {
		expect(normalizeEmail('sam@gmail.com')).toBe('sam@gmail.com');
	});
});
