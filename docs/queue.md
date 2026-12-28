# Work queue

Updated 2026-12-28.

## In progress

- Fix bugs in `docs/bugs.md`, one by one from the top. Now: #4 (no "Forgot password" flow). Flow 1 backend: done and reviewed (findings 1–3 to decide after frontend). Flow 2 (set new password) backend: done and reviewed (findings in chat, decide after frontend). Frontend stage for flows 1+2: done and reviewed. All flows built; waiting for you to test, commit and pick review findings (full list in chat). Decided: role-aware landing, revoke other sessions on reset, mark email verified on reset, confirm-password field, after reset go to login with "Password updated", 1h link

- Bug #5 part 1: remove Google disconnect (Option A: connect button only, card hidden once connected). Backend and frontend done and reviewed. Waiting for you to test and commit. Privacy policy wording fixed (revoke via Google; email support to delete tokens)
- Bug #5 part 2: "Update Password" in Settings. Flow 1 (change password): backend done and reviewed (findings in chat, you decide: wrong current password shows sign-in text; no per-account guess limit). Frontend done and reviewed (findings in chat: password error has no role="alert"; `Input` has no `autocomplete` prop so password managers may autofill the wrong field; check card width matches). Waiting for you to test and commit, then flow 2. Flow 2 (set password for Google-only users) after. Decided: action calls `auth.api` directly (no extra endpoint), sign out other devices, confirm field, Account card moved out of the settings form

## Up next

- If Google access is revoked from Google's side, `googleConnected` may stay true, so the connect card stays hidden (not checked). Also: tokens aren't deleted when Google rejects them; could auto-delete later

- Bug #3 review nits (you decide): on the client page a failed "Mark refunded" shows its error in the top banner, not next to the row; a successful one also reloads the whole client page (extra round trip)
- Bug #2 review items (you decide): (1) the disconnect event now re-runs on every repeat, so a Razorpay retry that arrives after the therapist has reconnected would mark them disconnected again (fix: skip if the signature is already in `razorpay_event`); (2) stale comment at `webhooks/razorpay/+server.ts:83` and the `recordWebhookEvent` docstring in `billing.ts:270-272`
- Bug #1 leftovers from review (you decide): an already-paid session still says "You'll be charged ₹X"; the cancel-fee API doesn't check session status; `openCancel` has no try/catch (no toast on network or session-expiry failure)

## Done

- Bug #3 fixed: refund actions moved to shared `refundActions.ts` and used on both the payments page and the client page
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
