# Bugs

From the bug sweeps on localhost:5173 (2026-12-24 to 2026-12-25). Nothing fixed yet.
Numbered by severity, most severe first. "(was #…)" gives the old numbers from the sweep rounds.

## Real

Seen happening, or certain from the code.

1. ~~**A late cancel charges a 100% fee in one click with no warning.** (was #66) The Cancel form in `Portal/PortalSessionList.svelte` posts `?/cancelSession` straight away. The fee comes from `src/lib/server/appointments.ts` ~561–578. Reschedule has a confirm dialog that states the fee; cancel has none. Not reproduced live (no session was within 1 day).~~ **Fixed 2026-12-26:** Cancel now opens a modal showing the fee first.
2. ~~**A Razorpay webhook is marked done before its work runs.** (was #78) `webhooks/razorpay/+server.ts:90-101,110-113` record the event (deduped by signature) and commit first, then run `handleSessionInvoicePaid` / `revokeConnectionByAccountId`. If the handler throws, Razorpay's retry is skipped as a duplicate. A paid invoice can stay unpaid (the cron sweep covers it only within its window), and a revoked connection can stay active. The same applies to `syncClientActivationForCap` (~line 233).~~ **Fixed 2026-12-26:** webhook does the work before recording the event, so a failed run is retried.
3. ~~**Refunds and "Mark refunded" on the client page give 404.** (was #25) `RefundPanel.svelte` posts to `?/refundManual` / `?/refundRazorpay`, and `PaymentHistoryList.svelte:216` posts to `?/dismissDoubleCharge`. Those actions exist only in `payments/+page.server.ts`, not on the client page. The same refund works from `/payments`.~~ **Fixed 2026-12-26:** refund actions moved to shared `refundActions.ts` and used on both the payments page and the client page.
4. ~~**"Forgot password?" is a dead link.** (was #1) Points to `/login` (`src/lib/components/Login/LoginForm.svelte:27`). From `/login/client` it sends clients to the practitioner login. No password reset exists in `src`, so email users who forget their password are locked out.~~ **Fixed 2026-12-26:** real forgot/reset password flow (`/login/forgot-password`, `/login/reset-password`) using better-auth's built-in reset.
5. ~~**Google Calendar can't be disconnected, and the password can't be set.** (was #52) Disconnect says "Set a password first", but `updatePassword()` (`settings/+page.svelte:286`) only clears the field. The user is stuck.~~ **Fixed 2026-12-28:** Google disconnect removed (connect button only, card hidden once connected; privacy policy updated). Settings → Account now changes the password, or sets a first one for Google-only users.
6. ~~**Saved 100% fee windows are lost, then quietly overwritten.** (was #51) After a reload, the 100% cancellation and reschedule selects are blank. The next save of any setting writes "No 50% tier". Cause: `settings/+page.svelte:156,163` sets the value with `String(...)`, but the options use number `value={o.hours}`, and `bind:value` compares strictly.~~ **Fixed 2026-12-28:** the 100% dropdown options are now text, so they match the saved value; the window shows after reload and isn't overwritten.
7. ~~**The WhatsApp webhook POST accepts anything and logs the whole body.** (was #77) `webhooks/whatsapp/+server.ts:21-25` has no signature check (a `ponytail:` comment says so), no size cap, and is exempt from the rate limit (`hooks.server.ts:20`). Anyone can flood the logs. Once Meta is subscribed, real phone numbers and message text are logged in plain text.~~ **Fixed 2026-12-28:** the POST now replies OK without reading or logging the body (incoming WhatsApp events aren't used). Add a Meta signature check before it ever handles events.
8. ~~**Rates and amounts aren't validated: bad values save, or give a 500.** (was #9, #17, #24, #26, #27, #37)~~ **Fixed 2026-12-28:** one shared check (whole rupees, up to ₹10,00,000; rates may be ₹0, charges at least ₹1) on client rate add/edit, client Payments tab charges, Settings session rate (plus Years of Experience 0–80) and calendar walk-ins; errors show on the form instead of saving or giving a 500. Invoice builder skipped (client-only, still in progress).
   - Client rate, add (`clients/+page.server.ts:52`) and edit (`clients/[clientId]/+page.server.ts:90`): `Number(rateRaw)` unchecked. -50 saves and shows "-₹50 / session"; "abc" gives a 500.
   - Client Payments tab: a decimal amount (1500.5) gives a 500. The local `parseAmount` (`clients/[clientId]/+page.server.ts:38`) has no `Number.isInteger` check; the shared one in `src/lib/server/payments.ts:51` does.
   - Settings: a session rate of 99999999999 overflows the integer column → 500. `parseIntOrNull` (`settings/+page.server.ts:145`) has no upper limit, and quietly turns "-5"/"abc" into empty and "12.5" into 12. Years of Experience uses the same path.
   - Calendar walk-in: a huge rate overflows `payment.amount`, but the session is still saved (the charge is outside the booking transaction, `calendar/+page.server.ts` ~410–430). The page doesn't refresh, so a retry says it overlaps a session that isn't shown.
   - Invoice builder: a line of -500 makes the total -₹500.00 (page is client-only, still work in progress).
9. ~~**A form blanks itself after saving, and a second Save undoes the change.** (was #28, #67) Fields are seeded once, then `use:enhance` resets the form.~~ **Fixed 2026-12-28:** portal "Your details" (both forms) and the booking note no longer reset after saving, so fields keep their values and a second Save changes nothing; the portal forms show a "Saved" toast.
   - Portal "Your details" (`portal/details/+page.svelte:15-16`, 31, 80): phone goes empty, timezone jumps back, date of birth/gender/city/state go blank. Saving with an empty phone deletes the verified number. No success message.
   - Booking note (`BookingNoteEditor.svelte`): textarea goes blank after saving; Save again wipes the note.
10. ~~**Rate limit trips fast.** (was #2) 30 requests per 60 s per IP over every non-webhook request: page loads, `__data.json`, form actions, hover preloads (`src/hooks.server.ts`, `src/lib/server/rateLimit.ts`). About 19 quick loads gave 429 on everything for a minute. An active logged-in user may hit it. Local dev also counts against the real Upstash store.~~ **Fixed 2026-12-29:** global limit raised to 150 requests per minute per IP, and skipped in local dev so it no longer uses the real Upstash store.
11. ~~**Duplicate keys crash lists (`each_key_duplicate`).** (was #36, #75)~~ **Fixed 2026-12-29:** slot lists are keyed by position and portal notes by note id, so duplicates no longer crash; the weekly editor now refuses a second slot with the same start time on a day.
    - ~~Two weekly slots with the same start time (the editor allows it, with only an overlap note): every matching weekday's day dialog fails to open. Keyed `{#each … (slot.startTime)}` at `SlotDesigner/DateSlotsPanel.svelte:120`, `Calendar/BookSlotDialog.svelte:65`, `Calendar/DiscoveryCallDialog.svelte:99`.~~
    - ~~Portal notes: `{#each … (n.date + n.text)}` (`portal/notes/+page.svelte:18`) throws for two identical notes on the same date. Seen in code only.~~
12. ~~**Escape doesn't close dialogs; no focus handling.** (was #10, #21, #84) `src/lib/components/utils/Dialog.svelte` is a `div role="dialog"` with no Escape handler, focus trap or initial focus. About 30 components use it, including the calendar DayDialog, Add charge/pack, Create/Edit group and ConfirmDialog. Because the overlay stays after Escape, it eats the next click (e.g. dashboard "+ New session" does nothing on the first click).~~ **Fixed 2026-12-29:** Dialog is now a native `<dialog>`: Escape closes it, Tab stays inside, focus starts on the ×, and clicking outside still closes it. Post composer errors now show inside the composer.
13. ~~**An out-of-range `?year=` gives a 500.** (was #39, #69, #83) `?year=99999` or `?year=-1` on `/calendar`, `/portal/calendar` and the public `/outreach/[token]` (line 41). Month is range-checked, year isn't (`dateParams.ts`).~~ **Fixed 2026-12-29:** a new `parseYearParam` only accepts whole years within 5 of this year; anything else falls back to this year, like a bad month does.
14. ~~**A huge `?page=` gives a 500.** (was #70, #79) `?page=1e20` on `/portal/payments`, `/portal/notes` and `/payments/clients/[clientId]` (line 15). The offset overflows (`src/lib/server/notes.ts:165`, `payments.ts:216`).~~ **Fixed 2026-12-29:** a new `parsePageParam` only accepts whole pages 1-10,000; anything else falls back to page 1 (also used by the community directory).
15. ~~**Asia/Kolkata can't be picked.** (was #59, #71) The settings list uses old names (Asia/Calcutta, Asia/Saigon, Asia/Katmandu, Europe/Kiev; `src/lib/server/timezone.ts`), and the portal server rejects Asia/Kolkata ("Pick a valid timezone") because `Intl.supportedValuesOf` lists only Asia/Calcutta (`portal/details/+page.server.ts` ~48).~~ **Fixed 2026-12-30:** all three timezone dropdowns use a hand-picked list of ~48 zones with readable labels like "(GMT+5:30) India — Kolkata", India first; old saved names show as their new name; the portal accepts any real timezone.
16. ~~**Portal session times and booking slot times use different timezones, with no labels.** (was #68) The session list uses the client's timezone; `BookSlotDialog.svelte` uses the therapist's.~~ **Fixed 2026-12-30:** open slots carry their exact UTC moment; the portal booking calendar groups them on the client's own days and labels them in the client's time; booking posts the moment and the server converts it back to the therapist's time; a "Times are shown in your timezone" note shows when the zones differ.
17. ~~**Payments totals stay stale after a refund in the modal.** (was #31) The tiles update only on reload; `RefundPanel` doesn't invalidate page data.~~ **Fixed 2026-12-30:** `RefundPanel` calls `invalidateAll()` after a refund (success or failure), so Paid/Total and the double-charge alerts refresh straight away; `update()` avoided so a refund error doesn't leak into other dialogs' `form`.
18. ~~**A specialty with a comma splits in two.** (was #54) "Anxiety, Grief" becomes two tags, because tags are joined and split on "," (`settings/+page.server.ts` ~174).~~ **Fixed 2026-12-31:** Settings splits typed specialties on commas into separate tags straight away, so the screen matches what is saved; "tag" wording renamed (Settings help text, resource "Tag" → "Type", signup placeholder), stale client-tags guide line removed.
19. ~~**A new community post doesn't show until reload.** (was #12) On `/community` and `/community/g/[slug]`. `posts` is copied once in `community/+page.svelte` and never re-synced. The comment in `PostComposer.svelte` `submit()` says this is intentional. Comments and deletes do update in place.~~ **Fixed 2026-12-31:** after a post saves, `PostComposer` calls `invalidateAll()` and both community pages re-copy `data.posts` in an `$effect`, so the new post shows straight away.
20. ~~**Login error shows on the Register form.** (was #3) `/login`: submit empty, then Register → "I'm a practitioner"; "Enter your email and password." appears under the untouched sign-up form. Both forms read one `form` in `src/routes/login/+page.svelte`.~~ **Fixed 2026-12-31:** login and register errors show only on their own tab.
21. ~~**Errors stay on screen after they're fixed or the dialog is closed.** (was #4, #11, #16, #41, #65, #72)
    - Feedback dialog: close and reopen, the error and typed email are still there. Errors use raw field names ("subject is required"), one at a time, with no required markers (`utils/FeedbackDialog.svelte`).
    - Payments: AddChargeDialog and PacksMakerDialog both get `message={form?.message}` (`payments/+page.svelte:135,140`). An Add charge error stays after close/reopen and also shows when Add pack first opens.
    - Add client: "Please enter their first and last name." stays after a valid name is typed.
    - Client detail: the Add charge error stays when you switch to the Info tab.
    - Settings: "Name is required" stays after a valid name is typed.
    - Weekly slot row: error stays after the row resets (`WeeklySlotRow.svelte`).
    - Portal phone: asks for the country code when one is already picked, accepts letters, shows the "verify on WhatsApp" hint for an invalid number, and stays after a fix.~~ **Fixed 2026-12-31:** each dialog/form keeps its own error and clears it on edit, reopen or tab change (Payments, Feedback, Add client, client detail, Settings, weekly slot row, portal phone); feedback errors use field labels; phone input drops letters; WhatsApp hint only for a valid number.
22. ~~**"+ Add slot" breaks after an 11:59 PM slot.** (was #38) The new slot defaults to 11:59–11:59 and fails "must end after it starts" (`SlotDesigner/nextSlot.ts`).~~ **Fixed 2026-12-31:** when the day is full, "+ Add slot" adds an empty slot with blank times instead of 11:59–11:59; the weekly template gets an unsaved row with Save and ×.
23. ~~**Deletes and disconnects don't use ConfirmDialog.** (was #29, #30, #64)
    - Resource delete uses a native `confirm()` (`Resources/ResourceList.svelte:43`).
    - Intake response delete uses an inline "Yes, delete / Cancel" row (`/intake/[responseId]`).
    - Google disconnect uses a yellow button and shows its error as a toast behind the modal; Razorpay disconnect uses an inline confirm.~~ **Fixed 2026-12-31:** intake response delete, resource delete and Razorpay disconnect now use ConfirmDialog (red button and errors inside the modal). Google disconnect was already removed in #5.
24. ~~**Razorpay disconnect confirm stays open after disconnecting.** (was #53) `confirmDisconnect` (`settings/+page.svelte:173`) is never reset.~~ **Fixed 2026-12-31:** the disconnect dialog closes once Razorpay is disconnected (done with #23).
25. ~~**Feedback spends its 1-per-day-per-IP limit before sending.** (was #81) `api/feedback/+server.ts:50-74`. If Resend fails, the user can't retry until tomorrow, and a shared office IP gets one feedback a day in total.~~ **Fixed 2026-12-31:** a failed send gives the slot back (`resetUsedTokens`) and shows "We couldn't send your feedback. Please try again."; limit raised to 3 a day per IP.
26. **JSON endpoints answer an expired session with a 302 to `/login`.** (was #82) `hooks.server.ts:127-128`. A `fetch()` caller gets HTML and the JSON parse fails, instead of a 401.
27. **No length limits on Name, Bio, Location, Specialties or Bank details,** on the client or the server. (was #56) A 2000-character name overflows the community feed.
28. **Avatar initials break.** (was #55) A trailing space shows "JUNDEFINED", and a name ending in an emoji shows a broken character (`utils/Avatar.svelte` `initials()`).
29. **Public profile always says "No posts yet."** (was #18) Hardcoded in `src/routes/t/[slug]/+page.svelte:156-160`, even when the therapist has posts. Possibly a placeholder for a later flow.
30. **Missing empty states.** (was #14, #85, #86)
    - Dashboard "Upcoming sessions": no `{:else}` in `/dashboard/+page.svelte`.
    - Clients page with 0 clients says "No clients match that search." (`(app)/clients/+page.svelte:166-167`).
    - Outreach page: nothing when there are no slots, and "Previous month" goes back into the past with no limit.
31. **Generic tab title on most pages.** (was #13, #87, part of #35) Pages without `<svelte:head>` show "Lumno — Why juggle five apps when one will do?", including dashboard, community, groups and the valid invite page. The client page keeps a stale title. Only guide, intake, intake/edit, intake/[responseId] and invoice set their own.
32. **Header page title is empty** on `/intake/edit`, `/community/directory`, `/community/groups` and `/community/g/[slug]`. (was #15)
33. **Testimonial links are placeholders.** (was #5) All three on `/` go to `https://www.instagram.com/instagram/`.
34. **[LOCAL ONLY] Local Razorpay plans charge old prices.** (was #23, #57) `/pricing` shows Basic ₹599 and Pro ₹999; local checkout charges ₹899 and ₹1,499. Prod prices are correct (confirmed 2026-12-26). The local plan ids in `.env` (e.g. `RAZORPAY_PLAN_ID_1`) likely point at old plans. Fix: update the local plan ids, no code change.
35. **Signature and secret compares aren't constant-time.** (was #80) The Razorpay SDK uses `===` (`razorpay.ts:493`), and so does the cron bearer check (`api/cron/reminders/+server.ts:33`). Both are unrate-limited. Not practical to exploit; `crypto.timingSafeEqual` would close it.
65. **Packs: something is wrong, needs checking.** Reported by you, details not known yet. Look over how packs are made, used and shown.
66. **Client information always looks editable.** On the client page, the information fields look like editable inputs all the time. They should look read-only until you click **Edit**, and only then become editable.

## Potential

Not confirmed, possibly by design, or minor.

36. **Deleting a client deletes their paid payment records,** probably by a database cascade. (was #32) This goes against the rule that paid payments can't be deleted.
37. **Past-date bookings are allowed.** (was #45) They show as "Completed" at once and still run the confirmed-booking email path. "Turn this day off" and "Add appointment" also show on past days.
38. **Add appointment has no pending state.** (was #40) A double-click sends two POSTs. The overlap check saves it, but a non-clashing walk-in could be booked twice (`AddAppointmentForm.svelte`).
39. **Cancelling a confirmed session is one click** with no confirmation (`DayDialog.svelte`). (was #46)
40. **A therapist who opens a client invite link is silently logged out.** (was #88) `invite/[token]/+page.server.ts:165-174` signs out any session whose email differs from the invited one, and the link is shown on the Clients page.
41. **Fake images are accepted.** (was #90) A text file named `.png` uploads to community posts and resources, because only the claimed content-type is checked (`lib/server/communityMedia.ts:150-154`, `lib/server/resources.ts:128-190`).
42. **Note markdown.** (was #62) Previews show raw markdown. `renderMarkdown` allows `<img>` with any external `src`, so a shared note can load a remote image in the client portal.
43. **Notes can't be deleted.** (was #34, #60) Private notes have no delete button or action; shared notes can't be deleted or unshared.
44. **Intake answers don't reach the client profile.** (was #33) After "Import as client", "From the client" says "Not provided yet".
45. **Paid features show on the Free plan, with the paywall only after use.** (was part of #35, #61) AI Chat shows the paywall only after sending, and the question is lost. "Send to client" (and likely Describe/Fix) shows the paywall only after clicking.
46. **Cancel errors are hidden.** (was #73) `/portal` never shows `form.message`; on `/portal/calendar` the error shows only inside the booking dialog.
47. **Leaving `/intake/edit` drops unsaved changes** with no warning (no `beforeNavigate` guard). (was #19)
48. **"Bookable slots" still lists taken or held slots.** (was #47) Clicking a held chip pre-selects the first client, not the holder.
49. **Pricing copy contradicts the home page.** (was #6)
    - Pricing says "Notes sent to clients automatically"; the home page says notes are shared only when you choose.
    - The Free plan shows a green ✓ next to "No AI features".
    - Pricing says reminders are email-only; the home page says WhatsApp or email.
50. **The pricing referral dialog closes on error** and loses the typed email (`pricing/+page.svelte` `confirmWithReferral`). (was #63)
51. **Resource links die after 1 hour.** (was #92) They're direct signed URLs (`X-Amz-Expires=3600`); community media avoids this with a redirect route. The list also shows no file type or size.
52. **Files removed from a draft post stay in storage.** (was #91) The upload starts when a file is picked; remove or close only drops the preview (`PostComposer.svelte`).
53. **"Copy to…" doesn't copy Max sessions.** (was #42)
54. **Nothing can end at midnight.** (was #44) 11:30 PM–12:00 AM is rejected. May be by design.
55. **Header name stays stale after a rename,** probably from the 5-minute better-auth cookieCache (`auth.ts:20-23`). (was #58)
56. **Login tab may go stale.** (was #7) In `src/routes/login/+page.svelte`, `?tab=` and `?as=` are read only when the page first loads, so moving between login links without a reload may show the wrong tab.
57. **An old invite link says "Invite not found… check the link in your email"** after "Resend invite", which misleads a client clicking the first email. (was #93)
58. **Rapid like taps can desync the heart from the server.** (was #89) `LikeButton.svelte` sends one request per tap with no ordering. A normal double-click is fine.
59. **`?reschedule=<id>` stays in the URL** after a successful reschedule. (was #74)
60. **Dashboard "Upcoming sessions" shows weekday and time but no date.** (was #49)
61. **Calendar edge cases (not reproduced).** (was #50) TodayDialog can read the wrong month mid-change; isToday uses browser time, not the therapist's timezone; `?day=31` isn't capped to the month.
62. **Settings → Payment Setup copy.** (was #20) "Razorpay connected · renews automatically" reads like the subscription. Guide step 6 points to a Google Calendar section at the bottom of Settings that wasn't confirmed to exist.
63. **Accessibility.** (was #8, #22, #48, part of #65)
    - Calendar day cells have no accessible names.
    - The client sidebar uses buttons, not links, so clients can't be opened in a new tab or linked to.
    - Mobile day list marks cancelled sessions only by dimming, with no "Cancelled" text.
    - The mobile menu button has no `aria-expanded`.
    - Every tag remove button has the same aria-label "Remove".
64. **Smaller issues.** (was #8, #35, #65, #76)
    - The Register "Who are you?" card has a large empty gap on desktop.
    - The empty-note error shows twice.
    - On the client page, "Confirm refund" is hidden inside a 260px scrolling list.
    - The floating "Save form" button covers the last intake question.
    - On `/intake/[id]`, a space is missing before "·Sent".
    - The booking note has no `maxlength`.
    - `/pricing` shows the login links when you're signed in.
    - GET `/subscribe` shows a raw "GET method not allowed" page.
    - Specialties allow case duplicates.
    - Client-heading errors show at the top of the form, not by the field.
    - An empty heading row stays on screen until reload.
    - `/t/[slug]` never shows years or rate, even when their toggles are on.
    - The portal Gender input is narrower than the other fields; City has no `required`.
    - A resource with sizeBytes "-5"/"abc" gets the misleading "under 20 MB" error (hand-made requests only).

## Not a bug

- `/t/[unknown-slug]` gave 500 because the local database wasn't running (ECONNREFUSED). With the database up it gives 404.

## Server checks that passed

Razorpay signature checks (raw body, fails closed, dedupe, amount check); WhatsApp GET verify; cron rejects without a valid secret; feedback validation and escaping; all `(app)` endpoints redirect when signed out; ownership checks (by code); OAuth state and no open redirect; no stack traces leak. Not checkable without secrets or a session: signed Razorpay events, cron passing auth, cross-tenant checks live.

## Test data left behind

- Round 6: ZZTEST Invitee client deleted (whether its 3 resource files left storage wasn't checked). About 4 orphan community uploads are probably in storage (#52). Likes, outreach and holiday are back off. **The agent changed settings temporarily to join the community, then restored them; check the fee windows (#6 can overwrite them on save).** You are logged out.
- Round 5: three cancelled or moved portal bookings (Dec 28 9 and 10 AM, Dec 29 9 AM IST). These may have created and then removed Google Calendar events, and sent booking/cancel emails. Portal details are restored; check that the phone still shows as verified.
- Round 4b: **Razorpay is disconnected.** Reconnect it at Settings → Online Payments → Reconnect, then turn "Let clients pay invoices in the portal" back on. Google is still connected (see #5). A pending Pro Razorpay subscription expires in about 30 minutes. All other settings are restored.
- Round 4a: cancelled walk-in "ZZTEST Bigrate" (Dec 30) plus cancelled or moved test sessions on Dec 20 and 31. Availability is restored to the original.
- Round 3: one local invite link for zztest+k7q2m@example.com (the email failed). Opening checkout made a pending Basic Razorpay subscription, which expires in about 30 min; its id may still be stored on your subscription row.
- "ZZTEST Walkin": a cancelled session on 2026-12-20 with a ₹0 charge row, and a "Moved" record on 2026-12-28. The app can't hard-delete these.

## Not tested yet

- `/intake/[responseId]` (no responses yet); `/community/join` (already a member); subscribe, cancel and welcome; "Continue with Google".
- Portal: paying (balance was ₹0, so no pay buttons, "payments paused", QR or bank details); the late-cancel fee live; markdown notes and the notes pager (nothing shared); real file upload; WhatsApp phone verification.
- Therapist app: completing a payment (checkout shows no Test Mode, so the local keys look live); upgrade, downgrade and cancel plan (the account is on Free); QR upload; dashboard "+ New session"; the holiday toggle; "Send to client" on notes; most settings fields.
