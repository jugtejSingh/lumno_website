# Work queue

Updated 2026-12-26.

## In progress

- Fix bugs in `docs/bugs.md`, one by one from the top. Now: #3 (refunds and "Mark refunded" give a 404 on the client page): refund actions moved to shared `refundActions.ts` and used on both pages; reviewed, waiting for your test/commit

## Up next

- Bug #3 review nits (you decide): on the client page a failed "Mark refunded" shows its error in the top banner, not next to the row; a successful one also reloads the whole client page (extra round trip)
- Bug #2 review items (you decide): (1) the disconnect event now re-runs on every repeat, so a Razorpay retry that arrives after the therapist has reconnected would mark them disconnected again (fix: skip if the signature is already in `razorpay_event`); (2) stale comment at `webhooks/razorpay/+server.ts:83` and the `recordWebhookEvent` docstring in `billing.ts:270-272`
- Bug #1 leftovers from review (you decide): an already-paid session still says "You'll be charged ₹X"; the cancel-fee API doesn't check session status; `openCancel` has no try/catch (no toast on network or session-expiry failure)

## Done

- Bug #2 fixed: Razorpay webhook now does the work before recording the event, so failed runs get retried; client-booking sync also reruns on repeats
- Bug #1 fixed: portal Cancel opens a modal with the current fee (`?/cancelFee` → cancel-fee API); red button text made white for readability

- Reorganized `docs/bugs.md`: duplicates merged, split into Real (#1–35) and Potential (#36–64), renumbered by severity. Bug numbers below are the old ones; each entry shows "(was #…)"

- Bug sweep 6: leftover routes, likes, uploads, logout. Findings in `docs/bugs.md` (#83–93)
- Server-side pass: webhooks, cron, endpoints. Findings in `docs/bugs.md` (#77–82)
- Bug sweep 5: client portal. Findings in `docs/bugs.md` (#66–76)
- Bug sweep 4b: settings, notes, billing, integrations. Findings in `docs/bugs.md` (#51–65)
- Bug sweep 4a: slots, availability, booking, calendar. Findings in `docs/bugs.md` (#36–50)
- Bug sweep round 3: clients, settings, billing, intake. Findings in `docs/bugs.md` (#23–35)
- Bug sweep round 2: therapist app. Findings in `docs/bugs.md` (#9–22)
- Live front-end bug sweep, public pages only (Chrome not logged in; therapist app + portal untested). Findings in chat 2026-12-24, fixes not yet chosen
- Plan prices on the site: Basic ₹599, Pro ₹999; added intake forms, public profile and client portal bullets to every plan (`src/lib/data/plans.ts`)
