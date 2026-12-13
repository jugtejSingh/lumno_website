// The one rule for emails in lumno: an email is saved and compared trimmed and in lowercase.
// Capitals in an address carry no meaning in practice (Gmail, Outlook and the domain part all
// ignore case), and better-auth already stores every login email this way. Our own data must
// follow the same rule, or `Sam@gmail.com` typed by a practitioner never matches the
// `sam@gmail.com` login.
//
// Client emails saved before this rule existed were NOT migrated and may still contain capitals.
// So any query that looks up `client.email` must compare `lower(client.email)` in SQL, and any
// comparison in code must normalise both sides.
export function normalizeEmail(email: string): string {
	const trimmedEmail = email.trim();
	const lowercaseEmail = trimmedEmail.toLowerCase();
	return lowercaseEmail;
}
