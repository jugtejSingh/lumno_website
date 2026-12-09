import { describe, it, expect } from 'vitest';
import { linkify } from '../../src/lib/linkify';

describe('linkify', () => {
	it('leaves text without links alone', () => {
		expect(linkify('hello 🌱 world')).toEqual([{ kind: 'text', text: 'hello 🌱 world' }]);
	});

	it('splits out http(s) links and drops sentence punctuation', () => {
		expect(linkify('See https://example.com/a?b=1. Thanks')).toEqual([
			{ kind: 'text', text: 'See ' },
			{ kind: 'link', text: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1' },
			{ kind: 'text', text: '. Thanks' }
		]);
	});

	it('adds https:// to bare www. links', () => {
		expect(linkify('www.example.com')).toEqual([
			{ kind: 'link', text: 'www.example.com', href: 'https://www.example.com' }
		]);
	});

	it('never turns other schemes into links', () => {
		const segments = linkify('javascript:alert(1) data:text/html,hi');
		expect(segments.every((s) => s.kind === 'text')).toBe(true);
	});
});
