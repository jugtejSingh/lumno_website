// A garbage ?month= (missing, non-numeric, or out of 0-11 range) must fall
// back to the current month instead of becoming NaN and silently breaking
// every date computation downstream.
export function parseMonthParam(raw: string | null, now: Date): number {
	if (raw === null) {
		return now.getMonth();
	}
	const value = Number(raw);
	if (Number.isInteger(value) && value >= 0 && value <= 11) {
		return value;
	}
	return now.getMonth();
}

// A bad ?year= (missing, non-numeric, fractional, or far outside the current
// year) must fall back to the current year instead of reaching the date
// queries and crashing them.
const YEARS_EITHER_SIDE = 5;

export function parseYearParam(raw: string | null, now: Date): number {
	const currentYear = now.getFullYear();
	if (raw === null) {
		return currentYear;
	}
	const value = Number(raw);
	const earliestYear = currentYear - YEARS_EITHER_SIDE;
	const latestYear = currentYear + YEARS_EITHER_SIDE;
	if (Number.isInteger(value) && value >= earliestYear && value <= latestYear) {
		return value;
	}
	return currentYear;
}
