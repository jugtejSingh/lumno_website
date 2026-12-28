# Work queue

Updated 2026-12-28.

## In progress

- Bug #8: rates and amounts not validated (5 places). Option A approved. Flow 1 (client rate on add/edit): backend done and reviewed (findings in chat: "1e3"/"0x10" accepted as whole numbers, harmless; existing amount error messages don't mention the ₹10 lakh cap). Frontend done and reviewed (no new problems; a closed-then-reopened add dialog still shows the old error, same as name/email, already bug #21). Flow 1 waiting for you to test and commit. Flow 2 (client Payments tab charges): done and reviewed (note: an unpaid charge already stored over ₹10 lakh couldn't be note-edited; data not checked). Waiting for you to test and commit. Flow 3 (Settings rate + years): backend done and reviewed (note: a rate already saved between ₹10 lakh and the column max, or years over 80, would block saving until edited; negligible). Frontend done and reviewed, no problems. Flow 3 waiting for you to test and commit. Flow 4 (calendar walk-in): done and reviewed, no problems (₹0 walk-in still saves its charge). All 4 flows built; waiting for you to test and commit, then say whether to mark #8 fixed. Went with recommendations: cap ₹10,00,000, ₹0 rate allowed, Years of Experience fixed in flow 3, invoice builder skipped. Later flows: 2 Payments tab charges, 3 Settings rate + years, 4 calendar walk-in



## Up next

- Bug #7 review note (you decide): the comment at `hooks.server.ts:18-20` says webhooks check their own signature; the WhatsApp one doesn't (harmless while it does nothing). Fix the comment or add the check when WhatsApp events are handled

- Bug #6 review note (you decide, existed before): a saved fee window that isn't one of the dropdown choices shows blank, and the next save resets it or fails

## Done

- Bug #7 fixed: WhatsApp webhook POST replies OK without reading or logging the body

- Bug #6 fixed: 100% fee window dropdowns keep their saved value
