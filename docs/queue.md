# Work queue

Updated 2027-01-01.

## In progress

- Client Info tab Edit button: text view by default, Edit opens the form with Save/Cancel (approved: option A, inline in the page; box "Your details" with rate + custom fields; Edit in top row; box also shows name, email, status; written and reviewed; waiting for your review)

## Up next

- Client Info Edit button review notes (you decide): FIXED 1 and 2 (stale field error and red banner now clear on Cancel). Still open: the form block needs re-indenting (run prettier); keyboard focus drops to the top of the page after Edit/Cancel

- #25 review notes (you decide): SECURITY: `resetUsedTokens` wipes all of an IP's sends for the day, and a logged-out user can make the send fail on purpose (e.g. an email like `a<b@c.d` passes our check but Resend rejects it), so they can send unlimited feedback; it also scans the whole Redis database on every reset. Suggested fix: `feedbackRatelimit.limit(clientAddress, { rate: -1 })` gives back only the one failed send. Nit: if Redis is down during the give-back, the user sees a generic 500 instead of the friendly message

- #23 review notes (you decide): prettier wants the redundant parens removed in the settings Disconnect `{#if}` and the ResourceList Delete button on one line (all three files already failed prettier before); the settings form's "Disconnect posts via formaction" comment and `isSave` check are now dead; focus return after the resource dialog closes not checked

- #22 review notes (you decide): blank time boxes show 12:00 AM but stay empty, so leaving one untouched gets "Every slot needs a valid start and end time" and 12:00 AM can't be picked without changing something else (TimeInput.svelte; also the date-override screen); × on the empty row leaves its error on screen; double-clicking Save can send two adds (same as the old + Add slot)

- #21 review notes (you decide): Add client dialog still shows the page-level form.message (stays after reopen; invite-bounce and resend errors show in a fresh dialog); portal phone still says "with country code" when one is picked, and pasting "+91 …" with India picked saves +9191…; Feedback reopen also wipes subject and message

- #20 review notes (you decide): ESLint fails on the bare `form;` line in login/+page.svelte:31 (fix: `void form;`, or set the tab from each form's enhance callback instead of an $effect); without JavaScript a sign-up error lands on the Log in tab (existed before); Google sign-in errors show in the email form's error spot

- #19 review notes (you decide): if the reload right after posting fails (network drops), the error page shows even though the post saved; the `untrack(...)` first copy of posts is now redundant (copied twice on load, harmless)

## Done

- Dropped: quiet fields (option D, fields look like text until hover/click) built for the client Info tab, then reverted — not liked

- Bug #25 fixed: a failed feedback send can be retried; limit is 3 a day per IP

- Bugs #23 and #24 fixed: intake, resource and Razorpay confirms use ConfirmDialog; disconnect dialog closes after disconnecting

- Bug #22 fixed: "+ Add slot" after an 11:59 PM slot adds an empty slot instead of a broken one

- Bug #21 fixed: stale errors clear on edit, reopen or tab change

- Bug #20 fixed: login and register errors show only on their own tab

- Bug #19 fixed: a new community post shows in the feed straight away
- Bug #18 fixed: specialties split on commas on screen straight away; "tag" wording renamed
