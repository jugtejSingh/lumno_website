# Work queue

Updated 2026-12-28.

## In progress



## Up next

- Bug #7 review note (you decide): the comment at `hooks.server.ts:18-20` says webhooks check their own signature; the WhatsApp one doesn't (harmless while it does nothing). Fix the comment or add the check when WhatsApp events are handled

- Bug #6 review note (you decide, existed before): a saved fee window that isn't one of the dropdown choices shows blank, and the next save resets it or fails

## Done

- Bug #7 fixed: WhatsApp webhook POST replies OK without reading or logging the body

- Bug #6 fixed: 100% fee window dropdowns keep their saved value
