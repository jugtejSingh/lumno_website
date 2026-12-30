// Shared by server and browser. A short hand-picked list, because Intl.supportedValuesOf('timeZone')
// has old names (Asia/Calcutta) and no UTC.

export type TimeZoneOption = { value: string; label: string };

// India first, then west to east.
const TIME_ZONES: { value: string; name: string }[] = [
	{ value: 'Asia/Kolkata', name: 'India — Kolkata' },

	{ value: 'Pacific/Honolulu', name: 'US — Hawaii' },
	{ value: 'America/Anchorage', name: 'US — Alaska' },
	{ value: 'America/Los_Angeles', name: 'US & Canada Pacific — Los Angeles' },
	{ value: 'America/Denver', name: 'US & Canada Mountain — Denver' },
	{ value: 'America/Phoenix', name: 'US — Arizona (Phoenix)' },
	{ value: 'America/Chicago', name: 'US & Canada Central — Chicago' },
	{ value: 'America/New_York', name: 'US & Canada Eastern — New York' },
	{ value: 'America/Halifax', name: 'Canada Atlantic — Halifax' },
	{ value: 'America/Mexico_City', name: 'Mexico — Mexico City' },
	{ value: 'America/Sao_Paulo', name: 'Brazil — São Paulo' },
	{ value: 'America/Argentina/Buenos_Aires', name: 'Argentina — Buenos Aires' },

	{ value: 'UTC', name: 'UTC' },
	{ value: 'Europe/London', name: 'UK & Ireland — London' },
	{ value: 'Europe/Lisbon', name: 'Portugal — Lisbon' },
	{ value: 'Europe/Paris', name: 'Central Europe — Paris' },
	{ value: 'Europe/Athens', name: 'Eastern Europe — Athens' },
	{ value: 'Africa/Lagos', name: 'West Africa — Lagos' },
	{ value: 'Africa/Johannesburg', name: 'South Africa — Johannesburg' },
	{ value: 'Africa/Cairo', name: 'Egypt — Cairo' },
	{ value: 'Africa/Nairobi', name: 'East Africa — Nairobi' },
	{ value: 'Europe/Istanbul', name: 'Turkey — Istanbul' },
	{ value: 'Europe/Moscow', name: 'Russia — Moscow' },

	{ value: 'Asia/Riyadh', name: 'Saudi Arabia — Riyadh' },
	{ value: 'Asia/Qatar', name: 'Qatar — Doha' },
	{ value: 'Asia/Kuwait', name: 'Kuwait' },
	{ value: 'Asia/Dubai', name: 'UAE — Dubai' },
	{ value: 'Asia/Muscat', name: 'Oman — Muscat' },
	{ value: 'Asia/Karachi', name: 'Pakistan — Karachi' },
	{ value: 'Asia/Kathmandu', name: 'Nepal — Kathmandu' },
	{ value: 'Asia/Colombo', name: 'Sri Lanka — Colombo' },
	{ value: 'Asia/Dhaka', name: 'Bangladesh — Dhaka' },
	{ value: 'Asia/Bangkok', name: 'Thailand — Bangkok' },
	{ value: 'Asia/Jakarta', name: 'Indonesia — Jakarta' },
	{ value: 'Asia/Singapore', name: 'Singapore' },
	{ value: 'Asia/Kuala_Lumpur', name: 'Malaysia — Kuala Lumpur' },
	{ value: 'Asia/Hong_Kong', name: 'Hong Kong' },
	{ value: 'Asia/Shanghai', name: 'China — Shanghai' },
	{ value: 'Asia/Tokyo', name: 'Japan — Tokyo' },
	{ value: 'Asia/Seoul', name: 'South Korea — Seoul' },

	{ value: 'Australia/Perth', name: 'Australia West — Perth' },
	{ value: 'Australia/Adelaide', name: 'Australia Central — Adelaide' },
	{ value: 'Australia/Brisbane', name: 'Australia Queensland — Brisbane' },
	{ value: 'Australia/Sydney', name: 'Australia East — Sydney' },
	{ value: 'Pacific/Auckland', name: 'New Zealand — Auckland' }
];

const OLD_TO_NEW_NAMES: Record<string, string> = {
	'Asia/Calcutta': 'Asia/Kolkata',
	'Asia/Saigon': 'Asia/Ho_Chi_Minh',
	'Asia/Katmandu': 'Asia/Kathmandu',
	'Europe/Kiev': 'Europe/Kyiv'
};

/** Maps an old zone name to its current one; anything else (including '') is returned unchanged. */
export function normalizeTimeZone(timeZone: string): string {
	const newName = OLD_TO_NEW_NAMES[timeZone];
	if (newName) {
		return newName;
	}
	return timeZone;
}

function currentOffsetText(timeZone: string): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		timeZoneName: 'shortOffset'
	}).formatToParts(new Date());
	for (const part of parts) {
		if (part.type === 'timeZoneName') {
			return part.value;
		}
	}
	return 'GMT';
}

function findListedName(timeZone: string): string | undefined {
	for (const entry of TIME_ZONES) {
		if (entry.value === timeZone) {
			return entry.name;
		}
	}
	return undefined;
}

/** Label like "(GMT+5:30) India — Kolkata". The offset is live, so it follows daylight saving. */
export function timeZoneLabel(timeZone: string): string {
	const normalized = normalizeTimeZone(timeZone);
	const name = findListedName(normalized) ?? normalized;
	return `(${currentOffsetText(normalized)}) ${name}`;
}

/** The dropdown options. A saved or guessed zone outside the list is appended so it is never lost. */
export function timeZoneOptions(current: string): TimeZoneOption[] {
	const options: TimeZoneOption[] = [];
	for (const entry of TIME_ZONES) {
		options.push({ value: entry.value, label: timeZoneLabel(entry.value) });
	}

	const normalizedCurrent = normalizeTimeZone(current);
	const isMissing = normalizedCurrent !== '' && findListedName(normalizedCurrent) === undefined;
	if (isMissing) {
		options.push({ value: normalizedCurrent, label: timeZoneLabel(normalizedCurrent) });
	}
	return options;
}

/** One-line hint for the portal when the client's timezone differs from the therapist's; otherwise null. */
export function portalTimezoneNote(
	displayTimezone: string,
	therapistTimezone: string
): string | null {
	const timezonesDiffer =
		normalizeTimeZone(displayTimezone) !== normalizeTimeZone(therapistTimezone);
	if (!timezonesDiffer) {
		return null;
	}
	return `Times are shown in your timezone: ${timeZoneLabel(displayTimezone)}`;
}
