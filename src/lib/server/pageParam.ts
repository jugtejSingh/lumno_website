// A bad ?page= (missing, non-numeric, fractional, zero, negative, or huge) must
// fall back to page 1 instead of reaching the database offset and crashing it.
const MAX_PAGE = 10_000;

export function parsePageParam(raw: string | null): number {
	if (raw === null) {
		return 1;
	}
	const value = Number(raw);
	if (Number.isInteger(value) && value >= 1 && value <= MAX_PAGE) {
		return value;
	}
	return 1;
}
