// Splits plain post text into text and link segments so URLs can be rendered as <a> tags
// without ever treating the text as HTML. Only http(s) links (and bare www.) become links.

export type TextSegment =
	{ kind: 'text'; text: string } | { kind: 'link'; text: string; href: string };

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
// punctuation that usually ends a sentence rather than the URL
const TRAILING_PUNCTUATION = /[.,!?;:)\]}'"]+$/;

export function linkify(input: string): TextSegment[] {
	const segments: TextSegment[] = [];
	let last = 0;
	for (const match of input.matchAll(URL_PATTERN)) {
		const start = match.index ?? 0;
		let url = match[0];
		const trailing = url.match(TRAILING_PUNCTUATION);
		if (trailing) {
			url = url.slice(0, -trailing[0].length);
		}
		if (start > last) {
			segments.push({ kind: 'text', text: input.slice(last, start) });
		}
		let href = url;
		if (!/^https?:\/\//i.test(url)) {
			href = `https://${url}`;
		}
		segments.push({ kind: 'link', text: url, href });
		last = start + url.length;
	}
	if (last < input.length) {
		segments.push({ kind: 'text', text: input.slice(last) });
	}
	return segments;
}
