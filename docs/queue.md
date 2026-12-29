# Work queue

Updated 2026-12-29.

## In progress

- Bug #11: duplicate keys crash lists (approved A+B, same start time only; Stage 1 backend done; Stage 2 frontend in progress)



## Up next

- Bug #10 review notes (you decide): stale comments now that the hook has no E2E switch: `playwright.config.ts:32` and `src/routes/forms/[token]/+page.server.ts:13` (E2E=1 now only turns off the intake-submit limiter)

- Bug #9 review note (you decide): saving a new unverified number also shows "Saved" (the pending hint shows next to it)

- Bug #8 review notes (you decide): "1e3"/"0x10" read as whole numbers (harmless); older amount messages (refunds, payments page) don't mention the ₹10 lakh cap; an unpaid charge already stored over ₹10 lakh couldn't be note-edited (data not checked)

- Bug #7 review note (you decide): the comment at `hooks.server.ts:18-20` says webhooks check their own signature; the WhatsApp one doesn't (harmless while it does nothing). Fix the comment or add the check when WhatsApp events are handled

- Bug #6 review note (you decide, existed before): a saved fee window that isn't one of the dropdown choices shows blank, and the next save resets it or fails

## Done

- Bug #10 fixed: global rate limit 150/min per IP, skipped in local dev

- Bug #9 fixed: portal details and booking note keep their fields after saving

- Bug #8 fixed: rates and amounts checked (client rate, Payments tab charges, Settings rate + years, calendar walk-in)

- Bug #7 fixed: WhatsApp webhook POST replies OK without reading or logging the body

- Bug #6 fixed: 100% fee window dropdowns keep their saved value
