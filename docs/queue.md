# Work queue

Updated 2026-12-29.

## In progress

- Bug #16: portal session times and booking slot times use different timezones, with no labels (B2: slots show only the client's time + "Times are shown in your timezone" note; B2 written and reviewed; reworked: open slots become UTC moments shown on the client's own days; backend written and reviewed, no bugs; backend + frontend written and reviewed, no bugs; waiting for your review)

## Up next

- Bug #15 review notes (you decide): the invite dropdown can list one extra option on the server or in the browser when the visitor's zone isn't in the list (dev warning at most); the GMT offset in labels fails on iOS 15.3 and older. (Buenos Aires old-name duplicate: ignored by you)

- Bug #13 review note (you decide): calendar prev/next can step past the ±5-year range and then jumps back to the current year, keeping the month (e.g. prev from Jan 2021 shows Dec 2026)

- Bug #12 review notes (you decide): pressing Escape twice while ConfirmDialog/Create group/Edit group is saving can close it anyway (Chrome lets a page block Escape once); keyboard Tab can get stuck in the post-likes dialog inside the media viewer (`MediaViewer.svelte:239-260`); after closing, focus may not go back to the button that opened the dialog (skipped on purpose; worst in Weekly slots and portal Reschedule)

- Bug #11 review notes (you decide): same-start slots already in the database stay; editing either one is refused until its start time changes; booking the second of such a pair uses the first one's end time and modality (`availability.ts:187`); both discovery-call buttons light up together

- Bug #10 review notes (you decide): stale comments now that the hook has no E2E switch: `playwright.config.ts:32` and `src/routes/forms/[token]/+page.server.ts:13` (E2E=1 now only turns off the intake-submit limiter)

- Bug #9 review note (you decide): saving a new unverified number also shows "Saved" (the pending hint shows next to it)

- Bug #8 review notes (you decide): "1e3"/"0x10" read as whole numbers (harmless); older amount messages (refunds, payments page) don't mention the ₹10 lakh cap; an unpaid charge already stored over ₹10 lakh couldn't be note-edited (data not checked)

- Bug #7 review note (you decide): the comment at `hooks.server.ts:18-20` says webhooks check their own signature; the WhatsApp one doesn't (harmless while it does nothing). Fix the comment or add the check when WhatsApp events are handled

- Bug #6 review note (you decide, existed before): a saved fee window that isn't one of the dropdown choices shows blank, and the next save resets it or fails

## Done

- Bug #15 fixed: timezone dropdowns are a readable hand-picked list, India first; portal saves Asia/Kolkata
- Bug #14 fixed: a bad or huge `?page=` falls back to page 1 instead of a 500
- Bug #13 fixed: a bad `?year=` falls back to this year instead of crashing the calendars
- Bug #12 fixed: Escape closes dialogs, Tab stays inside, focus starts on the ×; composer errors show inline
- Bug #11 fixed: duplicate keys no longer crash slot lists or portal notes; weekly editor refuses same start time

- Bug #10 fixed: global rate limit 150/min per IP, skipped in local dev

- Bug #9 fixed: portal details and booking note keep their fields after saving

- Bug #8 fixed: rates and amounts checked (client rate, Payments tab charges, Settings rate + years, calendar walk-in)

- Bug #7 fixed: WhatsApp webhook POST replies OK without reading or logging the body

- Bug #6 fixed: 100% fee window dropdowns keep their saved value
