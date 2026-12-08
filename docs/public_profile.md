# Public profile pages

A therapist can turn on a public profile page at a short URL (for example
`lumno.in/t/asha-rao`) and share it anywhere: Instagram bio, WhatsApp, email signature,
directories. Anyone can open it, even without signing in. It shows the therapist's professional
card and nothing else.

This is a separate feature from the Community (`docs/community.md`), but it reuses the same profile
fields.

## Ground rules

- **Opt-in, off by default.** No therapist gets a public page until they turn it on and pick a
  handle. Turning it off makes the URL 404 straight away.
- **Profile card only.** The page shows the fields listed below and nothing else. It never shows
  community posts, comments, groups, followers, or anything about clients, appointments, notes,
  payments or availability counts.
- **This doesn't change the Community rules.** `community.md` says nothing in the community is
  visible to logged-out visitors. That still holds: the public page reads from the `therapist`
  row, never from community tables. Update that ground rule to say "except the opt-in public
  profile, which shows profile fields only".
- **Not tied to community membership.** A therapist can have a public page without joining the
  community, and the other way round. Leaving the community doesn't turn the page off.
- **Unknown, off and hidden look the same.** All three return the same 404, so the URL can't be
  used to check whether someone has an account.
- **Prod app.** Schema changes go through `npm run db:generate` / `db:migrate`.

## What the page shows

| Field                          | Source                             | Shown when                            |
| ------------------------------ | ---------------------------------- | ------------------------------------- |
| Name                           | `user.name`                        | Always                                |
| Photo                          | `therapist.photoUrl` / S3 key      | If set, otherwise the initials avatar |
| Bio                            | `therapist.bio`                    | Always (required to turn the page on) |
| Specialty tags                 | `therapist.tags`                   | Always (at least 1 required)          |
| Session format                 | `therapist.sessionFormat`          | Always (required)                     |
| Location                       | `therapist.location`               | Always (required)                     |
| Years of experience            | `therapist.yearsExperience`        | Only if `publicShowYears` is on       |
| Session rate                   | `therapist.sessionRate` + currency | Only if `publicShowRate` is on        |
| "Book a discovery call" button | see Phase 2                        | Only if `publicBookingEnabled` is on  |

**Never shown:** email, phone, date of birth, organization, timezone, the internal `slug`, client
counts, reviews, or any "last active" information.

The show/hide toggles for years and rate are **separate** from the community ones
(`referralShowYears` / `referralShowRate`). Someone may be happy to show their rate to colleagues
but not to the whole internet, or the reverse.

---

## Phase 1: The public page

### 1. Handle and URL

**Includes**

- A handle the therapist picks when turning the page on, for example `asha-rao`.
- Public URL: `/t/[handle]`.
- Rules: 3–30 characters, lowercase `a–z`, `0–9` and `-`, no leading, trailing or double hyphens.
  Stored lowercase and unique.
- Reserved handles that can't be taken: route names (`login`, `pricing`, `community`, `settings`,
  `api`, `portal`, …), plus `admin`, `support`, `lumno`, `help` and similar.
- Suggested handle prefilled from the therapist's name, with a live "available / taken" check.
- Changing the handle is allowed, but the settings page warns that old links will stop working.

**Excludes**

- Redirects from old handles (v2 if people ask; see open questions).
- Custom domains.
- Reusing `therapist.slug` as the URL. It's a random UUID today (`createTherapistProfile`), and
  `community.md` uses it for `/community/t/[slug]`. Keep it as the internal identifier.

**Approach**

- Add `handle` (text, nullable, unique) to `therapist`. Null means "never picked one".
- Validate in one place: `src/lib/server/publicProfile.ts` → `validateHandle()`, which checks the
  format and the reserved list. The unique index is the final guard against two people taking the
  same handle at once; catch the unique-violation error (`dbErrors.ts`) and show "taken".
- The availability check is a small form action or `+server.ts` endpoint, rate limited.

### 2. Turning it on and off

**Includes**

- A "Public profile" card in Settings, or on the edit profile page once the community feature
  moves profile fields there (see `community.md` feature 1). It has:
  - On/off toggle.
  - Handle field.
  - Show years / show rate toggles.
  - "Allow search engines to list this page" toggle, off by default (see feature 4).
  - The full URL with a **Copy link** button and a **Preview** link that opens the page.
- Turning it on needs the same required fields as joining the community: photo, bio (80+
  characters), at least 1 tag, session format and location. If any are missing, the card lists
  them and links to where they're edited.
- Turning it off keeps the handle reserved for the therapist, so they get the same URL if they
  turn it on again.

**Excludes**

- A separate bio or photo just for the public page. It's the same profile everywhere.
- Scheduling the page to go live later.

**Approach**

- Add to `therapistSettings`: `publicProfileEnabledAt` (timestamp, null means off),
  `publicShowYears` (bool, default false), `publicShowRate` (bool, default false),
  `publicIndexable` (bool, default false), `publicProfileHiddenAt` (timestamp, set by platform
  admins, see feature 5).
- Defaults are "off" on purpose. Nothing about an existing therapist becomes public from the
  migration alone, so there's no backfill.
- Server functions in `publicProfile.ts`: `getPublicProfileSettings`, `enablePublicProfile`
  (checks required fields on the server, not only in the form), `disablePublicProfile`,
  `updatePublicProfileSettings`.

### 3. The page itself

**Includes**

- Route: `src/routes/t/[handle]/+page.server.ts` and `+page.svelte`, at the top level, **outside**
  `(app)` and `(portal)`, so the auth layouts don't run and no login is needed.
- Works the same signed in or out. A signed-in viewer doesn't see anything extra, and the owner
  sees the same page (plus a small "This is your public page · Edit" bar).
- Mobile-first layout, since most links will be opened from Instagram or WhatsApp on a phone.
- Uses the app's brand styling, with a small "Made with Lumno" footer linking to `/`.
- A "Report this profile" link in the footer (mailto to support in v1).

**Excludes**

- Comments, likes, follow buttons or reviews from visitors.
- Any list of the therapist's clients, sessions or community activity.
- A list or search of all public profiles. The community directory stays members-only.

**Approach**

- The `load` does one query: `therapist` joined to `user` and `therapistSettings`,
  `WHERE handle = $1 AND publicProfileEnabledAt IS NOT NULL AND publicProfileHiddenAt IS NULL`.
  Anything else → `error(404)`. Return a **plain object with only the allowed fields**, built
  field by field. Never spread the row, so a new column can't leak by accident.
- Years and rate are dropped on the server when their toggle is off, not hidden in the template.
- **Photo:** today `photoUrl` is the Google avatar URL from sign-in. If profile photos move to the
  private S3 bucket (as the community plan suggests), the page can't embed a short-lived
  `signedUrl` that people will cache or share. Serve it through `/t/[handle]/photo`, a
  `+server.ts` that runs the same visibility check and then redirects to a fresh `signedUrl`
  (with `Cache-Control: private, max-age` a bit shorter than the URL's lifetime).
- Caching: `setHeaders({ 'cache-control': 'public, max-age=60' })`, so turning the page off takes
  effect within a minute. Don't use long CDN caching or prerendering.
- Rate limiting: the global per-IP limiter in `hooks.server.ts` already covers `/t/*`. That's
  enough for viewing.
- `handleBetterAuth` still looks up the session on this route, which is fine. It only fills in
  `therapistId` for `(app)` routes, and the page doesn't need it.

### 4. Sharing and search engines

**Includes**

- Open Graph and Twitter meta tags (`og:title` = name, `og:description` = first ~150 characters of
  the bio, `og:image` = photo, `og:url` = canonical URL), so the link shows a proper preview card
  in WhatsApp, LinkedIn, Instagram DMs and so on.
- `<link rel="canonical">` pointing at `https://www.lumno.in/t/[handle]`.
- Search engines: **`noindex` by default.** Only when the therapist turns on "Allow search
  engines" does the page drop `noindex` and get added to `sitemap.xml`.
- A share button using the Web Share API on mobile, falling back to copy link.
- A downloadable QR code of the URL in settings (for clinic posters and visiting cards).

**Excludes**

- Generated OG images (a branded card with name and photo). v2.
- Schema.org markup. v2.

**Approach**

- Meta tags go in `<svelte:head>` on the page.
- `sitemap.xml/+server.ts` currently has a fixed `PAGES` list. Add a query for handles where the
  page is on, not hidden, and `publicIndexable` is true. Update the comment at the top of that file,
  which currently says only marketing pages belong in it.
- If `og:image` is the S3 photo, it has to be a stable public URL (the `/t/[handle]/photo`
  redirect works for this, since crawlers follow redirects).

### 5. Safety

**Includes**

- Platform admins can hide any public page (`publicProfileHiddenAt`), which 404s it and stops the
  therapist turning it back on until it's cleared. Uses the same admin allowlist as community
  moderation.
- If the community moderation lands first, a therapist whose community access is suspended
  (`communitySuspendedAt`) keeps their public page. Suspension is about community behaviour. Hiding
  the public page is a separate, explicit action.
- Bio is shown as **plain text with line breaks**, not markdown. It's lower risk on a public page,
  and there are no links to spam.
- Account deletion: the `therapist` row cascades away, and the URL 404s.

**Excludes**

- Automatic checks of what therapists write in their bio.
- A visitor-facing report form (v1 is a mailto link).

---

## Phase 2: Booking from the public page

### 6. "Book a discovery call" button

There's already a discovery-call booking flow at `/outreach/[token]` (`listAvailabilityForMonth`,
`createDiscoveryCall`). Its tokens expire after 7 days (`OUTREACH_LINK_DAYS`), so it can't be put
on a permanent public page.

**Includes**

- An optional toggle, `publicBookingEnabled`, off by default.
- When on, the public page shows "Book a free discovery call", which opens
  `/t/[handle]/book`. It shows the same calendar and form as the outreach page.

**Excludes**

- Booking paid sessions or creating client accounts from the public page.
- Showing availability on the profile page itself.

**Approach**

- Pull the outreach page's load and book action into shared helpers that take a `therapistId`, so
  `/outreach/[token]` and `/t/[handle]/book` both call them. Each route just resolves the
  therapist its own way (token vs. handle + visibility check).
- A permanent public form gets much more spam than a 7-day link. Add a dedicated `Ratelimit`
  (per IP and per therapist, like `intakeSubmitRatelimit`) and a honeypot field. Consider
  Turnstile if spam shows up.
- Add `publicBookingEnabled` (bool, default false) to `therapistSettings` in its own migration.

---

## Later (not in v1)

- Redirects from old handles after a change.
- View counts and simple analytics for the therapist.
- Generated OG share images and schema.org markup.
- Custom domains.
- Showing selected community posts on the public page (only if the therapist chooses each one;
  this would need its own decision against the community ground rules).

## Code layout

- Server logic: `src/lib/server/publicProfile.ts`
- Routes: `src/routes/t/[handle]/` (`+page.server.ts`, `+page.svelte`, `photo/+server.ts`, and
  `book/` in Phase 2)
- Settings card: `src/routes/(app)/settings/` (or the community edit profile page, once it exists)
- Components: `src/lib/components/publicProfile/`

## Suggested build order

1. One migration: `therapist.handle` + the `therapistSettings` columns. Add `validateHandle` and
   the settings card.
2. The public page with OG tags and `noindex`, plus the photo route.
3. Sitemap opt-in, QR code, share button.
4. Admin hide.
5. Phase 2 booking, as its own migration and PR.

Tests: integration tests for the visibility query (off, hidden, unknown handle, and toggles for
years and rate), checking that the load returns **only** the allowed fields. Unit tests for
`validateHandle`. A Playwright test that opens the page logged out.

## Open questions

- Should changing a handle keep the old one as a redirect for a while (for example 90 days), or
  just free it? (Recommended for v1: free it and warn in the UI.)
- Should search engine indexing be on by default once the page is on? (Recommended: off by
  default. Therapists can be identifiable to their own clients, so going into Google should be
  their choice.)
- Does a public page need the community's required fields (photo and 80-character bio), or is a
  shorter minimum fine?
- Should the organization name be an optional field on the page?
- Short handle path: `/t/asha-rao` or `lumno.in/asha-rao`? The root form is nicer to share, but
  every handle then competes with current and future top-level routes.
