# Clients who register as practitioners by mistake: brainstorm and plan

## 1. The goal as I understand it

Some clients go to lumno's homepage, click "Get started for free" and make a **practitioner**
account. Later their practitioner sends them a client invite, and they can't accept it. This has
happened three times. These users are not technical, so the fix can't depend on them reading
instructions carefully. We want to (a) stop it happening, and (b) when it does happen, make sure
the invite link still works.

## 2. What actually happens today (from reading the code)

Every button on the public site that says "sign up" leads to the practitioner sign-up:
`Hero.svelte`, `CtaBand.svelte`, `PricingSection.svelte` and `Nav.svelte` all link to
`/login?tab=register`. There's no "I'm a client" path except a small "Client? Log in here" link
under the login form, and the client page only lets you log in, not sign up.

What happens when the invite arrives depends on how they registered:

| How they registered | What the invite page does | Result |
|---|---|---|
| **A.** Email and password, **same email** as the invite, never clicked the verification email | Says "Log in as you@… to accept" → the `password` action calls `signInEmail` | **Stuck.** `requireEmailVerification: true` (`src/lib/server/auth.ts:32`) makes sign-in fail before `linkClientToUser` runs (and that function would have marked the email as verified). This is the most likely cause of a true dead end. |
| **B.** Email and password, same email, **did** verify, and is still logged in | "Join X's client portal" → `acceptAsSelf` | Works, but the user now has **both** a practitioner and a client account. `destinationFor` sends them to `/dashboard` first, so whenever they log in from `/login` they land in the practitioner app. |
| **C.** "Continue with Google" on `/login` | The Google callback quietly **creates a practitioner profile** (`login/google/callback/+page.server.ts`). After that it's the same as B | Works, but confusing. |
| **D.** A **different email** from the one the practitioner invited | "Wrong account" with a "Log out" button | Technically works, but a non-technical user doesn't understand what's wrong and gives up. |
| **E.** Any of the above, but the practitioner typed the client's email **with a capital letter** (e.g. `Sam@gmail.com`, common on phones) | The page compares emails exactly, capitals included | **Broken, even for the right person.** See flow E1 below. |

### E. The capital-letter bug (found later, now Flow 1)

Better-auth stores every login email in lowercase (`sign-up.mjs:166`, and the Google path in
`link-account.mjs`). But the client's email is stored **exactly as the practitioner typed it**,
only trimmed (`(app)/clients/+page.server.ts:32` → `addClient`). The invite page then compares the
two exactly, capitals included:

- `loggedInUser.email === invite.email` (load, `loggedInAsMatch` / `loggedInAsOther`)
- `event.locals.user.email !== invite.email` (`acceptAsSelf`)
- `eq(user.email, invite.email)`, the "do they already have an account?" lookup (load and the
  `password` action)

When the practitioner saved `Sam@gmail.com`:

1. **Someone logged in as `sam@gmail.com` (for example a therapist) sees "Wrong account" for
   their own invite.** After R2 they'd be logged out automatically.
2. **There's a new dead end for anyone who already has an account.** The lookup doesn't find
   their account (`hasAccount` is false), so the page shows "Create account". Better-auth sees the
   email already exists and quietly returns a fake user, which is its usual protection against
   revealing who has an account (`sign-up.mjs:201–209`). `linkClientToUser` then fails on that
   fake id, and they get "the invite could not be attached to your account". Retrying fails the
   same way.
3. **Brand-new clients using Google break too.** When they come back from Google, their session
   email is lowercase, the invite email has a capital, and they're shown "Wrong account".

This may be the cause of some of the three incidents. I can't tell which without seeing the real
emails in the database.

## 3. Questions for you

1. Do you know which of A–D the three people hit? (Same email or a different one? Password or
   Google? What did they see on the screen?) If you can't tell, I'll assume A and D, because those
   are the dead ends.
2. Do they usually register **before** the invite arrives (they find lumno on their own), or
   **after** it (they get the invite email, then go to lumno.com instead of clicking the link)?
   This decides whether a check at registration time helps at all.
3. When we find a practitioner account that is plainly a mistake (no clients, no appointments,
   created recently), may the invite flow **delete that practitioner profile** (only the
   practitioner row, not the login), or should it only hide it / leave it for you to clean up?
   Remember that `lumno_admin` is read-only, so it can't do the cleanup.
4. Are you okay with the practitioner sign-up page asking an explicit "Who are you?" question first?
   It adds one click for real practitioners.
5. Can practitioners themselves be clients of other practitioners (a supervisor or their own
   therapist)? If yes, we can't simply block a user from having both roles.

### Your answers (13 Dec 2026) and what they change

1. **Unknown which case.** So every dead end gets fixed: R1 (A) and R2 (D) both stay.
2. **Unsure about timing, but checks should be stronger.** P3 stays and covers **both** email
   sign-up and first-time Google sign-in. Because of answer 5 it has to be a **warning**, not a
   block (see below).
3. **Leave cleanup to them, and no deleting for now.** Deleting a practitioner would also mean
   cancelling their membership, if they have one. So R3 can *ask* them, but it never deletes
   anything (see R3).
4. **The "Who are you?" fork may help, but OAuth counts as registering and asks nothing.** So P1
   and R4 have to ship **together** as one flow. Otherwise Google sign-in skips the question
   entirely. Practitioners logging in with Google again must not see the question. Only the
   *first* Google sign-in (no practitioner profile yet) gets it.
5. **Practitioners can be clients too.** One login holding both roles is normal and must keep
   working. So nothing can block a user from having both. P3 becomes "You have a pending client
   invite from X. Open it, or carry on setting up a practice", with both choices allowed.

## 4. Ideas (options), with pros and cons

### Prevent it

**P1. A "Who are you?" fork before sign-up.** `/login?tab=register` first shows two large cards:
"I'm a practitioner: set up my practice" and "My practitioner invited me". The second card shows
"Open the invite email from your practitioner and tap the button in it. You don't need to sign up
here." and a link to the client login.
- Pros: catches people at the exact moment they make the mistake. Frontend only. Small.
- Cons: one extra click for real practitioners. Someone in a hurry can still pick the wrong card.

**P2. Wording on the homepage and nav.** Next to every "Get started" button, add a small line such
as "Invited by your practitioner? Use the link in your email." and a "Client login" link in the nav.
- Pros: tiny, no risk.
- Cons: people who don't read won't read this either. Use it alongside P1, not instead of it.

**P3. Look for a pending invite at sign-up.** On sign-up (email or Google), if the email has a
pending client invite, don't create a practitioner. Show "Your practitioner X has invited you as a
client. We've sent the invite email again." and resend it.
- Pros: makes the mistake impossible for that email.
- Cons: only helps when the invite already exists (see question 2). It also tells whoever types an
  email whether that address has a pending invite. That leak is small, and saying "we've resent it"
  without naming the practitioner shrinks it. Needs backend work.

**P4. Say it in the invite email.** Add a line: "Tap the button below. Don't sign up on the lumno
website, that's for practitioners."
- Pros: one line of copy.
- Cons: only helps when the invite arrives before they go to the homepage.

### Recover when it happens anyway

**R1. Same email: the invite link works even when the email isn't verified (case A).**

Note: it's the **email** that gets marked verified, never the password.

*How it breaks today, step by step:*

1. The client goes to the homepage, clicks "Get started" and registers as a practitioner with
   `sam@gmail.com` and a password.
2. The account is created with `emailVerified = false`, and we send them a "verify your email"
   link. They ignore it or never see it.
3. Later their practitioner invites `sam@gmail.com` as a client, and they click the invite link.
4. The invite page sees that an account for `sam@gmail.com` already exists, so it says "Log in
   as sam@gmail.com to accept" and asks for the password.
5. They type the correct password. The page calls better-auth's `signInEmail`, and better-auth
   refuses because our config has `requireEmailVerification: true` and their email isn't
   verified.
6. They see an error and can't get any further. The step that would link them as a client
   (`linkClientToUser`) never runs.

The twist is that `linkClientToUser` already sets `emailVerified = true` itself. The reasoning is
that the invite link was emailed to that address, so whoever clicked it has that inbox. It just
never gets the chance to run, because the sign-in fails first.

*The key fact:* better-auth's `signInEmail` (v1.7.0,
`node_modules/better-auth/dist/api/routes/sign-in.mjs`) does its checks in this order:

1. Look up the user. If there isn't one, it fails with "invalid email or password".
2. **Check the password** (line 332). If it's wrong, it fails with "invalid email or password".
3. **Only then check whether the email is verified** (line 339). If it isn't, it fails with
   `EMAIL_NOT_VERIFIED`.

So an `EMAIL_NOT_VERIFIED` error is itself proof that the password was correct. Better-auth only
gets that far after the password has passed. We don't need to check the password ourselves, and
we don't need to override or wrap `signInEmail`.

*What R1 changes,* inside the invite page's password step, when an account already exists:

1. **Call `signInEmail` as now.**
2. **If it fails with `EMAIL_NOT_VERIFIED`, the password was right, so mark the email as
   verified.** That's the same thing `linkClientToUser` already does, only earlier. The invite
   link proves they own the inbox, and the password proves they own the account.
3. **Call `signInEmail` again.** It succeeds this time, they're logged in and linked as a
   client, and they land in `/portal`.
4. **Any other error, including a wrong password, is shown as it is today.** Nothing gets
   changed.

*Why not "verify first, then undo it if the password is wrong":*
- A wrong password would briefly mark a stranger's account as verified.
- If the request crashed or timed out between the two writes, the account would stay verified.
- Two requests at the same moment could undo each other.

The error-code version never changes anything until the password is proven, so it avoids all of
that.

*One side effect:* our config has `sendOnSignIn: true` (`src/lib/server/auth.ts`). The first,
failing `signInEmail` call makes better-auth send a "verify your email" email (our 12-hour resend
limit still applies). The person might get one stray verification email right after accepting
the invite. It's harmless, but they may be confused by it.

*What R1 doesn't fix:* that person still has a practitioner profile as well. So if they ever log
in from the practitioner login page (`/login`), they'll land in `/dashboard`. You chose to leave
that cleanup to them.

- Pros: fixes the only true dead end. Small, backend only.
- Cons: touches auth, so it needs care (see the risks section).

**R2. Logged in with a different email: log them out automatically (case D).**

*Today:* someone logged in with a different email from the invite sees a "Wrong account" screen
with a "Log out" button. Non-technical users don't understand it and give up.

*The change:* when the invite page loads, if someone is logged in **with a different email** from
the invite, log them out right there and show the normal invite form. There's no screen to
explain and no button to tap. They then sign up or log in as the invited email like anyone else,
which creates a fresh session. (Better-auth uses one session cookie, not separate access and
refresh tokens, so a new sign-in is all that's needed.)

*Why not log out every visitor:*
1. **Google sign-in would loop forever.** "Continue with Google" on the invite page sends them
   back to that same page, now logged in with the invited email, and `acceptAsSelf` finishes the
   job from there. Logging out on every arrival would log them out the moment they came back.
2. **The same-email case doesn't need it.** Someone already logged in as the invited email can
   accept straight away (`acceptAsSelf`). Logging them out would only make them type their
   password again.

*What gets logged out:* only the session in **this browser**. We delete that session row and
clear the cookies, the same way `hooks.server.ts` already does for removed clients. Their
sessions on other devices are left alone. Wiping every session the account has gains nothing, and
it would log a practitioner out on their phone too.

*Things to know:*
- **A practitioner who opens a client's invite link to test it** gets silently logged out of their
  dashboard. Since practitioners can be clients too (your answer 5), that will happen now and then.
  It's an annoyance, not a dead end.
- **The logout happens when the page loads,** which is a side effect on a plain page visit. Email
  link scanners (Outlook, Gmail) don't carry the user's cookies, so they can't trigger it. The one
  real trigger is the user opening the link.
- **It doesn't replace R1.** In the unverified same-email case they aren't logged in at all,
  because better-auth never gave them a session.
- **They can't make a second account with an email that already has one.** The form asks them to
  log in instead (R1's path).
- The "Wrong account" branch in `+page.svelte` and `loggedInAsOther` in the load become dead code
  and get removed.

- Pros: removes the step they don't understand entirely. Fewer branches on the invite page.
- Cons: the silent logout of a practitioner who opens the link to test it.

**R3. Ask about the practitioner account after they accept (cases B and C), but never delete
it.** After a successful accept, if the same login also has a practitioner profile, ask: "You
also have a practitioner account. Did you make it by mistake?"

*Why no delete:* deleting a practitioner would also mean cancelling their membership, if they
have one. That's out of scope for now, so nothing gets deleted or cancelled.

*Open question: what does "yes, by mistake" do, if it can't delete?* Some options:
- **a.** Only show a message: "No problem. Use the client login from now on: lumno.com/login/client."
  No code beyond the message. The practitioner account stays and they just ignore it.
- **b.** a, plus remember their answer so that a plain login lands in `/portal` instead of
  `/dashboard`. This needs a new column (a database stage), and only changes where they land.
- **c.** a, plus let you know (an email or a log line) so you can clean up and cancel by hand.

My pick is **a** for now (the smallest). b or c can come later if the problem keeps coming back.

- Pros: the user learns which login is theirs, and nothing risky happens.
- Cons: the practitioner account and any membership stay. Their confusion about `/login` sending
  them to `/dashboard` is reduced, but not removed.

**R4. First-time Google sign-in asks first and creates no practitioner row until they answer.**

*Today:* the first time someone uses "Continue with Google" on `/login`, the Google callback
(`login/google/callback/+page.server.ts`) creates a practitioner profile straight away with
`createTherapistProfile`. Nobody is asked anything.

*The change:*
1. The callback no longer calls `createTherapistProfile`. If the Google user has no practitioner
   profile yet, it sends them to a new "Who are you?" page (the same question as P1).
2. **"I'm a practitioner"** → only now is the practitioner row created, and they go to
   `/dashboard`.
3. **"My practitioner invited me"** → no practitioner row is created. We log them out and show
   "Open the invite email from your practitioner and tap the button in it."
4. **They close the tab without answering** → no practitioner row. Next time they use Google on
   `/login`, they get the question again.
5. Practitioners who already have a profile never see the question. They go straight to
   `/dashboard` as today.

*What "no row" can and can't mean:* better-auth creates its own login rows (`user`, `account`,
`session`) during the Google sign-in, **before** our callback runs, and we can't stop that. What
we hold back is the **practitioner** row. That row is what turns a login into a practice.

*Things to know:*
- A Google user who answers "invited" is left with a bare login (no practitioner, no client).
  When their invite arrives, the invite page sees an existing account and says "Log in as … to
  accept" with a password box. They have no password, so they must use "Continue with Google" on
  that page (which works). The wording should point them to Google. I'll handle that in this flow.
- If that bare login wanders into the practitioner app, `hooks.server.ts` logs them out with the
  "Your account is no longer linked to a profile" banner, which is misleading here. It's worth
  sending them back to the "Who are you?" page instead.
- Email sign-up needs nothing extra: P1 asks before the form is shown, so no row exists until they
  pick "practitioner" and submit.

- Pros: closes path C, and nothing is created until the person has said what they are.
- Cons: one extra click the first time a real practitioner uses Google. A new page and a change to
  the callback.

### My recommendation

Do the dead-end fixes first, then prevention, as these tiny flows in this order:

(Revised after your answers. E1 was added in front as the most important.)

1. **E1:** every email is lowercase, so the invite page matches the right account
   (details in section 5).
2. **R1:** an unverified same-email account can accept the invite (fixes the real dead end).
3. **R2:** automatic logout when the logged-in email differs from the invite. This **must** come
   after E1. Otherwise a capitalised invite would log out the right person.
4. **P1 + R4 + P2:** "Who are you?" fork for email sign-up **and** first-time Google sign-in,
   plus the homepage and nav wording.
5. **P3 (warning only):** pending-invite check at email sign-up and first-time Google sign-in.
   The person can still carry on as a practitioner.
6. **P4:** a line in the invite email (copy only, could be folded into 4).
7. **R3:** after accepting, ask about the extra practitioner account. Message only, no delete
   (option a, unless you pick b or c).

If you'd rather stop it happening before fixing recovery, swap 3 to the front. It's frontend only
and the quickest win.

## 5. Flow 1 in detail (E1): every email is lowercase

**Status: done (13 Dec 2026).** Backend committed in `277392e`; frontend written (waiting for
your commit). By your choice, these were dropped for now: the prod mixed-case login check
(review item 1), the `therapistUpgrade.ts` recipient fix (review item 2), and running the
integration tests.

Goal: one rule everywhere. **An email is saved and compared in lowercase.** Better-auth already
does this for login emails, so the work is making our own code (client emails, and our own
lookups) follow the same rule.

Capitals in an email are allowed but carry no meaning in practice (the domain ignores case by
definition, and Gmail, Outlook etc. ignore it before the @ too). So lowercasing both sides is
the right comparison.

### Your answers (13 Dec 2026)

- **No migration.** Existing mixed-case client emails stay as they are. Every comparison
  lowercases **both** sides, so old invites still match. Consequence for later flows: any new
  query that looks up `client.email` (for example P3's "does this email have a pending invite?")
  must compare `lower(client.email)` in SQL, because old rows may still have capitals.
- **Yes to `autocapitalize="off"`** on the "Add client" email box (Stage 3).
- Still open: the read-only prod check that no **login** email has capitals
  (`SELECT count(*) FROM "user" WHERE email <> lower(email);`). Expected 0. See Risks.

### Stage 1: database

Skipped. No schema change and no data migration.

### Stage 2: backend

A small helper, `normalizeEmail(email)` (trim, then lowercase), in a new file
`src/lib/normalizeEmail.ts` next to `isValidEmail.ts`. It's used everywhere an email is saved or
compared:

| File | Change |
|---|---|
| `src/lib/server/clients.ts` (`addClient`) | Save and send the invite to `normalizeEmail(input.email)`. This covers both "Add client" and the intake import, which also goes through `addClient`, so the "Add client" page itself doesn't need its own copy of the rule. The "is this the practitioner's own email?" and duplicate checks use the normalised email too (the duplicate check keeps `lower(client.email)` in SQL for old rows). |
| `src/routes/invite/[token]/+page.server.ts` | Every comparison and lookup uses `normalizeEmail(...)` on **both** sides: `loggedInAsMatch` / `loggedInAsOther`, the `existingUser` lookup in the load and in the `password` action, the email passed to `signInEmail` / `signUpEmail`, and the check in `acceptAsSelf`. This is what makes old mixed-case invites work without a migration. |
| `src/lib/server/therapistUpgrade.ts` (`requestTherapistUpgrade`) | Look up the user by `normalizeEmail(email)`. Today `Sam@gmail.com` typed into sign-up doesn't find the existing `sam@gmail.com` account, so the "add a practice to your account" email is never sent. |
| `src/lib/server/billingReferrals.ts` (`findTherapistIdByEmail`) | Look up by `normalizeEmail(email)`. Today a referrer email typed with a capital isn't found. |

Tests (in `tests/integration/inviteActions.test.ts` and the client tests):
- An invite saved as `Invited@Example.com` (an old, un-migrated row) with a logged-in
  `invited@example.com` → the "Join" screen, and `acceptAsSelf` links and goes to `/portal`.
- The same invite with an existing `invited@example.com` account → "Log in and accept" (not
  "Create account"), and the `password` action signs in with the lowercase email and links.
- `addClient` with `Sam@Gmail.com` saves `sam@gmail.com` and sends the invite there.
- A user who also has a **therapist** row accepts with `acceptAsSelf` → linked, and lands on
  `/portal`.
- `requestTherapistUpgrade` and `findTherapistIdByEmail` find the account when given capitals.

### Stage 3: frontend

`autocapitalize="off"` (and `autocorrect="off"`) on the email box in the "Add client" form.

Done: `Input.svelte` got two optional props, `autocapitalize` and `autocorrect`, passed onto
the `<input>`. `ClientForm.svelte` sets both to `"off"` on its email box. No other form changes.

### Risks

- If any **login** email in prod is mixed-case (the open prod check), lookups on the lowercase
  email would miss it. Better-auth has always lowercased, so I expect 0.
- Old client rows keep their capitals, so every future lookup on `client.email` has to use
  `lower(...)`. Writing it down here and in a code comment on `normalizeEmail` is the guard.

## 5b. Flow 2 in detail (R1): an unverified same-email account can accept the invite

(Revision 2, 13 Dec 2026, rewritten after E1 against the current code. The problem itself is
explained under **R1** in section 4.)

### Goal

Someone who registered as a practitioner with `sam@gmail.com` and a password, and **never
verified the email**, can accept a client invite for `sam@gmail.com`. They type their password
on the invite page and land in `/portal`, linked as the client. Today that sign-in is refused
with `EMAIL_NOT_VERIFIED`, and they are stuck.

Out of scope for R1: the practitioner profile they also have (R3), a person logged in with a
different email (R2), and people who forgot their password.

### Stages

- **Database:** skipped. No schema change; `user.emailVerified` already exists.
- **Backend:** everything below.
- **Frontend:** skipped. The page already shows "Log in as … to accept" with a password box, and
  that's the screen this person sees.

### Questions for you

1. **Which option (below)?** I recommend A.
2. **The stray email.** With option A, the first (refused) sign-in makes better-auth send a
   "verify your email" email (`sendOnSignIn: true`, at most once per 12 hours). So the person
   may get one verification email just after accepting the invite. Clicking it only verifies an
   already-verified email, so it does no harm. Is that OK?
3. **Protecting against a better-auth upgrade.** Option A is only safe because better-auth checks
   the password **before** it checks verification. That holds in 1.7.0, but `package.json` has
   `"better-auth": "^1.6.23"`, so any 1.x release can be installed without anyone choosing it.
   The invite tests use a **fake** better-auth, so they can't catch a change in that order. Pick
   one (or both):
   - **(a) Pin better-auth to exactly `1.7.0`** in `package.json`. Upgrades then happen only on
     purpose, and the upgrader re-checks `sign-in.mjs`. Changing `package.json` also changes the
     lock file (`npm install`), which I'd only do with your OK.
   - **(b) Neither:** just the comment in the code pointing at `sign-in.mjs`.

   A test against the real better-auth would also catch it, but tests come after the whole plan
   is done (see "Tests for later" below). My recommendation: **(a)** now, so we're covered until
   then.

### Your answers (14 Dec 2026)

1. **Option A.**
2. **The stray verification email is fine.**
3. **Pin better-auth to exactly `1.7.0`.**

### Options

**A. Act on better-auth's `EMAIL_NOT_VERIFIED` error (recommended, the original plan).**
Call `signInEmail`. If it fails with `EMAIL_NOT_VERIFIED`, the password was correct (better-auth
only gets to that check after the password has passed), so mark the email verified and call
`signInEmail` again.
- Pros: we never touch passwords or password hashes ourselves. Small and easy to read. Nothing is
  written to the database until better-auth has accepted the password.
- Cons: depends on the order of better-auth's checks (question 3). Sends one stray
  verification email (question 2). Two sign-in calls instead of one.

**B. Check the password ourselves first.** Load the user's password hash from the `account`
table, check it with better-auth's own hasher (`(await auth.$context).password.verify`), mark
the email verified if it's right, then call `signInEmail` once.
- Pros: no stray email. Doesn't depend on the order of better-auth's checks.
- Cons: we copy part of better-auth's sign-in into our code, and it has to stay in step with
  it. 1.7.0 already added a new `issuer` check on the password account that we'd also have to
  copy. A mistake here is a security bug in sign-in. More code in a sensitive place.

**C. Turn off `requireEmailVerification`.** Rejected: it would let every unverified
practitioner log in, which is a separate product decision and much wider than this bug.

### Backend changes (option A)

**`src/routes/invite/[token]/+page.server.ts`**, the `password` action:

1. Move the `existingUser` branch into a helper, `signInExistingInvitedUser(email, password,
   headers)`, which returns the user id:
   1. Call `auth.api.signInEmail` as now. If it works, return the user id.
   2. If it fails and `isEmailNotVerifiedError(error)` is true: call
      `markEmailVerifiedThroughInvite(email)`, then call `signInEmail` a second time and return
      its user id.
   3. Any other error is thrown on unchanged, so the action's existing `catch` still runs it
      through `describeAuthError`. A wrong password changes nothing in the database.
2. `isEmailNotVerifiedError(error)`: true when the error is better-auth's `APIError` with
   `body.code === 'EMAIL_NOT_VERIFIED'`.
3. `markEmailVerifiedThroughInvite(email)`: sets `emailVerified = true` on the user with that
   (lowercase) email. A comment explains why this is allowed: the invite link was emailed to
   this address, and better-auth has just accepted the password. It's the same reasoning as
   `linkClientToUser`, which already marks the email verified, only earlier.
4. A comment on the second `signInEmail` call says this relies on better-auth checking the
   password before verification, with the file and line (`sign-in.mjs`, v1.7.0).
5. **Tidy-ups moved here from the E1 review (item 4):** the "already lowercase" comment above
   `findUserByInvitedEmail(invite.email)` sits right before a helper that lowercases again. I'll
   reword the comment and drop repeated `normalizeEmail` calls on the email that
   `loadValidInvite` has already lowercased (in the `password` action only; R2 tidies the load).

If the second `signInEmail` fails (for example the database blips), the email stays verified.
That's fine because the password was proven. The person sees the normal error and can retry.

**`package.json`**: only if you pick 3(a). Change `"^1.6.23"` to `"1.7.0"`.

`svelte-check` will be run on the stage. No tests are written in this flow.

### Tests for later (written once the whole plan is done, not in this flow)

In `tests/integration/inviteActions.test.ts`, with the fake better-auth:

- Unverified user, correct password: the fake `signInEmail` fails first with
  `EMAIL_NOT_VERIFIED` and then succeeds → the user is now verified, `signInEmail` was called
  twice, the client is linked, and the action goes to `/portal`.
- Unverified user, wrong password: the fake fails with `INVALID_EMAIL_OR_PASSWORD` → the
  "incorrect" message, `signInEmail` called once, the user is **still unverified**, and the
  client is **not** linked.
- Verified user (the existing test "signs an existing user in instead of signing up") still
  calls `signInEmail` once.

- The retry still fails with `EMAIL_NOT_VERIFIED` (the update matched no row) → the error goes
  through `describeAuthError` and the client is not linked (from the R1 review, item 6).

And one test against the **real** better-auth: an unverified user with the wrong password gets
`INVALID_EMAIL_OR_PASSWORD`, never `EMAIL_NOT_VERIFIED`. This guards the order of checks that
option A relies on.

### Decisions I'd be making on your behalf

- Helper names as listed above.
- Marking verified by email rather than by user id (the email is what better-auth just
  accepted; the lowercase lookup is the same one `findUserByInvitedEmail` uses).
- No new message for the user: on success they go straight to `/portal`.

### Risks

- **The order of better-auth's checks** (question 3). If a future version checked verification
  first, a wrong password would mark a stranger's email verified. It would not sign them in,
  though: the second `signInEmail` still checks the password.
- **"The invite link proves they own the inbox" is weaker than it sounds.** The practitioner
  also sees the invite link (to share it by hand when the email fails). So whoever the
  practitioner hands the link to can mark that email verified, but **only** if they also know
  the account's password. `linkClientToUser` already relies on this same reasoning today, so R1
  doesn't add a new hole.
- One stray verification email (question 2).
- After R1 they still have a practitioner profile, so logging in from `/login` takes them to
  `/dashboard`. R3 deals with that.

## 5c. Flow 3 in detail (R2): logged in with a different email → logged out automatically

(14 Dec 2026. The idea, and why only a *different* email is logged out, is under **R2** in
section 4.)

### Goal

Someone opens an invite while logged in with a **different** email from the invite (case D). Today
they see a "Wrong account" screen with a "Log out" button, which non-technical users don't
understand. After R2, the page logs them out by itself and shows the normal invite form, so they
can sign up or log in as the invited email.

Not changed: someone logged in **as** the invited email still gets "Join X's client portal"
(`acceptAsSelf`), including when they come back from "Continue with Google".

### Stages

- **Database:** skipped.
- **Backend:** the invite page's `load` logs out a different-email session.
- **Frontend:** remove the "Wrong account" screen, and show a short notice if you pick it
  (question 1).

### Questions for you

1. **Say anything after the logout?** One case makes silence confusing: they click "Continue
   with Google", pick the wrong Google account, and land back on the same form with no
   explanation. Options:
   - **(a) A short notice above the form (recommended):** "You were logged out of
     other@gmail.com because this invite is for sam@gmail.com." Shown once, on that page load
     only.
   - **(b) Nothing:** just the normal form.
2. **Practitioners testing their own invite links** get logged out of their dashboard (on this
   browser only). This was the "con" in section 4. Still OK?

### Your answers (14 Dec 2026)

1. **No notice (b).** Just log them out and show the normal invite form, so they log in or sign
   up as the invited email and go through the usual setup. So there's no `loggedOutEmail` and no
   notice in the frontend below.
2. **Yes**, it's fine that a practitioner testing their own invite link gets logged out.

Option A, approved.

### Options

**A. Log out inside the page `load` (recommended).** Call `auth.api.signOut` with the request's
headers. better-auth's `sveltekitCookies` plugin (`auth.ts:86`) clears the session cookies through
`event.cookies`, so the page that comes back is already logged out.
- Pros: one request, nothing for the user to click, small change.
- Cons: a page load with a side effect (see Risks).

**B. Redirect through a logout step.** `load` redirects to a small logout endpoint, which signs
out and redirects back to the invite.
- Pros: the page `load` itself stays side-effect free.
- Cons: an extra route and an extra round trip, for the same result.

### Backend changes (option A), `src/routes/invite/[token]/+page.server.ts`

1. A new helper, `logOutDifferentAccount(event)`, calls `auth.api.signOut({ headers })` and
   returns nothing. A comment says why: a session for a different email only blocks the invite,
   and only this browser's session is ended (other devices stay logged in, the same as the
   existing `/logout` route).
2. In `load`:
   - If someone is logged in and it's **not** the invited email: call `logOutDifferentAccount`,
     then build the page as if nobody were logged in. With question 1(a), also return
     `loggedOutEmail` (the email that was logged out) for the notice.
   - `loggedInAsOther` is removed from what `load` returns. `loggedInAsMatch` stays.
3. **Not done (reverted 14 Dec 2026, your call):** tidy-ups from E1 don't belong in R2. E1
   review items 4 and 5 are open again, for your end-of-feature review. What was planned:
   - Item 4: the `load` lowercases the invited email itself and then helpers lowercase it again.
     It'll lowercase once and pass that along.
   - Item 5: `acceptAsSelf` checks "is anyone logged in?" before a helper that also handles
     that. Add a one-line comment saying the check is there so TypeScript knows `locals.user`
     exists. `acceptAsSelf` keeps refusing a different email (403), in case someone posts to it
     directly.

### Frontend changes, `src/routes/invite/[token]/+page.svelte`

1. Remove the `{:else if data.loggedInAsOther}` "Wrong account" block, including its Log out
   form.
2. With question 1(a): above the invite form, if `data.loggedOutEmail` is set, a one-line
   notice: "You were logged out of {loggedOutEmail} because this invite is for {invite.email}."
3. Any Google error (`data.oauthError`) still shows, as it does today on the normal form.

### Tests for later

- Logged in with a different email → the session is ended, the page shows the normal form
  (`loggedInAsMatch` false), and with 1(a) `loggedOutEmail` is set.
- Logged in **as** the invited email → not logged out, "Join" screen.
- Both of the above with a **capitalised** invite (moved from E1 review item 3).
- `acceptAsSelf` from a different user → 403, client not linked, capitalised invite (E1 item 3).
- After the logout, the next request has no `locals.user`, and `data.signedIn` is false on the
  logout response itself (R2 backend review, item 1).

### Decisions I'd be making on your behalf

- Helper and field names (`logOutDifferentAccount`, `loggedOutEmail`).
- The notice wording.
- Only this browser's session is ended, not every device's (as section 4 says).

### Risks

- **A side effect on a page load.** Email link scanners don't carry the user's cookies, so they
  can't trigger it. SvelteKit re-runs `load` after a form submit, but by then the person is
  already logged out (or logged in as the invited email), so nothing more happens.
- **Wrong Google account.** If they pick the wrong Google account, better-auth may already have
  created a bare login for that Google email before we log it out. That happens today too (they
  get "Wrong account"). R2 doesn't add or clean up these logins.
- **The practitioner testing their link** (question 2).
- **Logging someone out with a link** (from the R2 backend review). Any practitioner can send
  someone a valid invite link, and opening it logs them out on that browser. Image tags and
  iframes from other sites can't do it (no cookies sent), and invalid, expired or used tokens log
  nobody out. A nuisance, not a takeover.

## 5d. Flow 4 in detail (P1 + R4, then P2): "Who are you?" before anything is created

(15 Dec 2026. The ideas are under **P1**, **P2** and **R4** in section 4.)

### Goal

Nobody becomes a practitioner without saying so first.
- **Email sign-up (P1):** "Register" on `/login` first asks "Who are you?". The sign-up form only
  appears after "I'm a practitioner".
- **First-time Google sign-in (R4):** the Google callback no longer creates a practitioner
  profile by itself. Someone with no practice yet is asked the same question first.
- **P2:** a small line next to the homepage "Get started" buttons for invited clients.

Practitioners who already have a practice never see the question (your answer 4).

### Questions for you

1. **Split P2 into its own flow?** P1 and R4 must ship together (Google would skip P1
   otherwise), but P2 is only homepage wording and doesn't depend on them. Per "one tiny flow at
   a time" I recommend: **this flow = P1 + R4**, and **P2 next as its own small flow.**
2. **Someone who is already a client uses "Continue with Google" on the practitioner login.**
   Today they get a practice created silently (this is case C). After R4 they'll be asked "Who
   are you?". If they answer "My practitioner invited me", should they be:
   - **(a) sent to their client portal (recommended):** they're already a client, so there's
     nothing to wait for.
   - **(b) logged out with the "open your invite email" message,** like everyone else.
3. **Coming from the pricing page.** A logged-out practitioner who clicks "Buy" on `/pricing`
   is sent to `/login?tab=register`. Should they skip the question, since buying a plan already
   says they're a practitioner?
   - **(a) Skip it (recommended):** the pricing page sends them to
     `/login?tab=register&as=practitioner`, which opens straight on the form.
   - **(b) Ask everyone,** one extra click.
4. **A Google login with no practice and no client row opens the practitioner app.** This
   happens if they closed the tab at the question. Today `hooks.server.ts` logs them out with
   "Your account is no longer linked to a profile", which is wrong for them.
   - **(a) Send them to the "Who are you?" page instead (recommended).** A small change in
     `hooks.server.ts`, for practitioner-app pages only. The client-portal behaviour (a removed
     client) stays as it is.
   - **(b) Leave it.** They see the misleading banner, then get the question the next time
     they use Google on `/login`.
5. **The invite page and Google-only accounts** (from R4's "things to know"). Someone who
   answered "invited" has a Google login with no password. Their invite page says "Log in as …
   to accept" with a password box, and they have no password. Continue with Google on that page
   works, but nothing points them to it. I recommend **a separate small flow after this one**,
   since it's a different page. Or it can go into this flow.

### Your answers (15 Dec 2026)

Yes to every recommendation: 1 P2 becomes its own flow after this one; 2(a) an existing client
who answers "invited" goes to `/portal`; 3(a) the pricing page skips the question; 4(a) a bare
login on a practitioner-app page goes to the question page; 5 the invite-page hint for
Google-only accounts is a separate flow after this one. Option A.

Added after talking through the **Log in** tab (15 Dec 2026), both approved:
- **Email login on the practitioner page by a client:** no practice but a client row → go to
  `/portal` instead of "This account has no practice set up."
- **Google from the Log in tab by a client:** no practice but a client row → `/portal`, without
  the question. Register's Google still asks.

### Options for the "Who are you?" question

**A. A question on `/login` for email, and a separate page for Google (recommended).**
- Email: when "Register" is picked, the page shows two cards, and the form only after
  "I'm a practitioner". Nothing changes on the server: no row exists until the form is submitted.
- Google: the callback sends a first-time user (no practice) to a new page,
  `/login/who-are-you`. That page is needed because by then better-auth has already logged them
  in, so the answer has to be saved on the server.
- Pros: the email path stays frontend-only. Google is handled where the login actually happens.
- Cons: the same two cards appear in two places (one shared component fixes that).

**B. Ask on `/login` for both, before Google starts.** Hide the Google button until they pick
"practitioner", and remember the answer through the Google round trip.
- Cons: it doesn't help someone who uses Google from the **Log in** tab for the first time. That
  path still needs the callback check. So it's A plus extra work.

### Stages

- **Database:** skipped. Nothing new is stored; the practitioner row is just created later.
- **Backend:** the Google callback, the new `/login/who-are-you` page's server code, and
  (question 4a) `hooks.server.ts`.
- **Frontend:** the cards on `/login`, the new page, and the client-login message.

### Backend changes (option A)

**`src/routes/login/google/callback/+page.server.ts`**
- Remove the `createTherapistProfile` call. A Google user on the practitioner login with no
  practice yet is redirected to `/login/who-are-you`. Everything else (the client role, existing
  practitioners going to `/dashboard`) stays the same.

**New `src/routes/login/who-are-you/+page.server.ts`**
- `load`:
  - Nobody logged in → `/login`.
  - Already a practitioner → `/dashboard`. They never see the question.
  - Otherwise, show the page.
- Action `practitioner`:
  - Needs a logged-in user.
  - If they're already a practitioner (for example a double-click), just go to `/dashboard`.
  - Otherwise create the practice with `createTherapistProfile(userId, { photoUrl })`, exactly
    what the callback does today, then go to `/dashboard`.
  - `therapist.userId` is unique, so if two clicks race, the second insert's "already exists"
    error also just goes to `/dashboard` instead of crashing.
- Action `invited`:
  - If they already have a client row (question 2a), go to `/portal`.
  - Otherwise log them out (`auth.api.signOut`) and go to `/login/client?invited=1`.
- Helper names: `isAlreadyPractitioner(userId)` (wraps the existing `therapistFor`),
  `createPracticeForGoogleUser(user)`, `isUniqueViolation(error)`.

**`src/lib/server/loginActions.ts`** (Log in tab, email)
- In `signInEmailAction`, when the practitioner page finds no practice for the account: if the
  account has a client row, keep the new session and go to `/portal`. Only with no client row
  either, discard the session and show today's error. The client page is unchanged. A helper
  `destinationAfterPractitionerLogin(userId)` returns `/dashboard`, `/portal` or nothing.

**`src/lib/server/loginActions.ts`** (Google, which tab it came from)
- `signInGoogleAction` reads a hidden form field `from` (`login` or `register`, anything else
  counts as `register`) and adds it to the callback URL:
  `/login/google/callback?role=Therapist&from=login`. The client page doesn't send it and is
  unchanged.
- It's only a hint about which screen they were on. It can't create anything on its own: the
  worst a faked value does is skip the question for someone who already has a client row.

**`src/routes/login/google/callback/+page.server.ts`** (addition)
- For the practitioner role with no practice: if `from=login` and the account has a client row,
  go to `/portal`. Everyone else with no practice goes to `/login/who-are-you`.

**`src/hooks.server.ts`** (only with question 4a)
- In the "user with no practice and no client row" check, practitioner-app pages redirect to
  `/login/who-are-you` instead of logging out. Client-portal pages keep today's logout and
  "account removed" message.

**Backend as built (15 Dec 2026), where it differs from the plan above**

- No new destination helper (simplified at your request). The existing `destinationFor`
  (practice first, then client) is used for the practitioner email login and for Google from the
  Log in tab; `destinationForRole` for the client page and for Google from Register.
  `destination.ts` is unchanged. `loginActions.ts` only adds `parseGoogleStartScreen` and
  `googleCallbackUrlFor`.
- **`hooks.server.ts`:** on practitioner-app pages the client row is never looked up (only
  portal pages do that). So the new check looks it up itself: no practice and no client row →
  `/login/who-are-you`, while a client is left to the existing gate, which sends them to
  `/portal`.
  - **Behaviour change:** before, a client-only login that opened a practitioner-app page
    (e.g. typed `/dashboard`) was logged out with "no longer linked to a profile". Now they go to
    `/portal`.
  - The portal-page logout is unchanged. Its practitioner-app `else` branch
    (`/login?error=account_removed`) could no longer run, so I removed it. The "account removed"
    banner on `/login` is now never triggered (it stays until you decide).
- **`src/routes/+layout.server.ts` (the `pending_plan` risk):** the layout used to consume the
  cookie on any logged-in request. It now only consumes it once the login has a practice, so
  "I'm a practitioner" → `/dashboard` → `/pricing` still works, for existing clients too (review
  item 1). The cookie expires after an hour anyway.
- **who-are-you `invited`** sends an existing practitioner to `/dashboard` instead of logging
  them out (review item 2).
- **who-are-you `invited` no longer logs anyone out** (your call, 15 Dec 2026). Someone with
  neither row stays logged in and goes to `/login/client?invited=1`. If they then open the invite
  link in the same browser, the invite page sees the same email and goes straight to "Join".

### Frontend changes

**New `src/lib/components/Login/WhoAreYou.svelte`** (shared by both places)
- Two large cards, both buttons:
  - "I'm a practitioner": "Set up my practice."
  - "My practitioner invited me": "I want to book and see my sessions."
- It doesn't decide what happens; the page that uses it does.

**`src/routes/login/+page.svelte`**
- When "Register" is picked, show `WhoAreYou` first, with the Google button and the form
  hidden.
  - "I'm a practitioner" → today's Google button and sign-up form, as now.
  - "My practitioner invited me" → "Open the invite email from your practitioner and tap the
    button in it. You don't need to sign up here." and a "Client? Log in here" link to
    `/login/client`.
  - A "Back" link returns to the two cards.
- The "Log in" tab is unchanged.
- With question 3a, `?as=practitioner` opens straight on the form. Only
  `src/routes/pricing/+page.svelte` (its two "Get started" links) uses it.

**`src/lib/components/Login/GoogleSignIn.svelte`**
- An optional `from` prop, sent as a hidden `from` field when set. `/login` passes `login` or
  `register` depending on the tab. `/login/client` passes nothing.

**New `src/routes/login/who-are-you/+page.svelte`**
- Title "Welcome to Lumno", then `WhoAreYou`. Each card submits its action (`practitioner` or
  `invited`).

**`src/routes/login/client/+page.svelte`**
- With `?invited=1`, show a banner: "Open the invite email from your practitioner and tap the
  button in it to finish joining." This page already shows other banners the same way.

### Tests for later

- The callback: a first-time Google user on the practitioner login → `/login/who-are-you`, and
  no practitioner row is created.
- Who-are-you `practitioner` → the row is created and they land on `/dashboard`. Twice in a row
  → still one row, no crash.
- Who-are-you `invited` → no row; logged out → `/login/client?invited=1`. With a client row
  (2a) → `/portal`.
- An existing practitioner opening `/login/who-are-you` → `/dashboard`.
- Email login on `/login` by a client-only account → `/portal`, with the session kept. By an
  account with neither row → today's error, with the session discarded.
- Google from the Log in tab (`from=login`) by a client-only account → `/portal`, no question.
  From Register → the question.
- A logged-out POST to both who-are-you actions; the pricing cookie surviving callback →
  question → `/dashboard` (from the backend review).
- With 4a: a bare login on a practitioner-app page → `/login/who-are-you`. A bare login on a
  client-portal page → logged out as today.

### Decisions I'd be making on your behalf

- The URL `/login/who-are-you`, the card wording, and the component and helper names.
- The "invited" answer on the Google page logs them out. A bare Google login with nothing behind
  it is useless to keep, and the invite page logs them in again with Google anyway.
- The answer isn't saved anywhere. Closing the tab means they get the question again next time.

### Risks

- **Real practitioners using Google for the first time get one extra click.** People who already
  have a practice never see it.
- **Bare Google logins pile up** for people who answer "invited" (better-auth creates the login
  before our code runs). They're harmless, and the same as today with the "Wrong account" case.
  Nothing cleans them up.
- **`pending_plan`:** a practitioner who picked a plan, then signed up with Google for the first
  time, used to land on `/dashboard`, and the root layout then sent them to `/pricing`. Now they
  answer the question first. The cookie survives that step, so after "I'm a practitioner" the
  layout still sends them to `/pricing`. I'll check this while building the backend.

## 5e. Flow 5 in detail (P2): homepage wording for invited clients

(15 Dec 2026. The idea is under **P2** in section 4.)

### Goal

- A small line under the homepage sign-up buttons, telling invited clients to use their invite
  email instead.
- Frontend only.

### What's there today

- Homepage sign-up buttons, all going to `/login?tab=register`:
  - `Home/Hero.svelte:23` "Start free"
  - `Home/PricingSection.svelte:14` "Start now, free forever"
  - `Home/CtaBand.svelte:8` "Get started"
- Nav (`utils/Nav.svelte`): already has "Client login" on desktop and mobile, so P2's nav half is
  already done. The nav "Get started for free" button has no room for a line under it.

### Questions for you

1. **Wording.** My suggestion: "Invited by your practitioner? Use the button in your invite
   email." plus a "Client login" link after it for people who've already joined. OK, or other
   wording?
2. **Which buttons?** All three homepage buttons (recommended), or only the Hero?
3. **The `/pricing` page "Get started" buttons:** leave them alone? (Recommended: that page is
   for practitioners buying a plan, and the "Who are you?" question is already skipped there.)

### Your answers (15 Dec 2026)

- 1 the suggested wording; 2 all three homepage buttons; 3 `/pricing` left alone. Nav unchanged.
  Option A.

### Options

- **A. One small `InvitedClientHint.svelte` component, used under all three buttons.**
  (Recommended)
  - Pros: one wording in one place; every entry point covered.
  - Cons: the same line three times on one page.
- **B. Only under the Hero button.**
  - Pros: least clutter.
  - Cons: people who scroll down and click the lower buttons don't see it. P1's cards still
    catch them.
- **C. Write the line inline in each of the three files.**
  - Cons: three copies of the wording to keep in sync. No real pro over A.

### Stages

- Database: skipped.
- Backend: skipped.
- Frontend: the new component, used in the three homepage files.

### Frontend changes (option A)

- New `src/lib/components/Home/InvitedClientHint.svelte`: one small muted line with the wording
  and a "Client login" link to `/login/client`. Centred or left-aligned to match the section
  it's in (the Hero and Pricing switch to centred on mobile).
- `Hero.svelte`, `PricingSection.svelte`, `CtaBand.svelte`: add `<InvitedClientHint />` under the
  button.

### Tests for later

- None worth writing: static text. A quick look in the browser covers it.

### Decisions I'd be making on your behalf

- The component name, font size and colour (muted, like the Hero's facts line).

### Risks

- None in code. People who don't read won't read this either; that's why P1 does the real work.

## 6. Decisions I'd be making on your behalf, and risks

- **Security (R1):** the email is only marked verified after better-auth has accepted the
  password, which the `EMAIL_NOT_VERIFIED` error proves. A wrong password changes nothing.
- R1 relies on better-auth checking the password **before** it checks verification. That's true
  in v1.7.0, but a future upgrade could change the order. The invite tests use a fake
  better-auth, so they can't catch that. See question 3 in section 5b (pin the version now; a
  test against the real better-auth is in "Tests for later").
- An account that registered with Google has no password. Its owner would use "Continue with
  Google" on the invite page, which already works, so R1 doesn't cover it.
- After R1, this user still has a practitioner profile, so logging in from `/login` goes to
  `/dashboard`. R3 (a later flow) only tells them to use the client login. It doesn't delete
  anything.
- I haven't reproduced cases A–D in a browser. The table comes from reading the code.

## 7. Reviews

### E1 backend review (13 Dec 2026)

Reviewed: `src/lib/normalizeEmail.ts`, `addClient` in `src/lib/server/clients.ts`,
`src/routes/invite/[token]/+page.server.ts`, `src/lib/server/therapistUpgrade.ts`,
`src/lib/server/billingReferrals.ts`, and their tests. Nothing has been changed from it.

**Verdict:** no bugs that break E1. Nothing else in `src/` still compares emails with capitals
mattering. Better-auth 1.7.0 lowercases the email on sign-in, sign-up and Google sign-in. Reading
the integration tests against `setup.ts` and `helpers.ts`, they should pass, and each "capitals"
test would have failed on the old code. They still haven't been run (no local test DB).

Each finding is sorted by **when** it's worth doing, given the later flows in section 4, so we
don't polish code that R1 or R2 is about to rewrite.

**For E1, now**

1. **Medium, only if prod has mixed-case login emails.** The new lookups compare `user.email`
   to the lowercased email, with no `lower()` on the stored side. A login saved as
   `Sam@gmail.com` would stop being found, and if both `Sam@x` and `sam@x` existed as separate
   accounts, either could accept the other's invite. R1 and R2 use the same lookup, so this
   stays true for them. **Action:** run the prod check before deploying:
   `SELECT count(*) FROM "user" WHERE email <> lower(email);`. If 0, nothing to change.
2. **Low.** `therapistUpgrade.ts:65` sends the "add a practice" email to the address as typed
   (`Sam@Example.com`), not the account's stored address. No later flow touches this file.
   **Suggested:** send to `existingUser.email`, and make its test check the recipient, not only
   that one email was sent.

**Carried into a later flow (that flow rewrites the code involved)**

3. **Test gap: no test that a *different* logged-in user is still refused when the invite has
   capitals.** R2 replaces the "Wrong account" screen (`loggedInAsOther`) with an automatic
   logout, so a test of today's load output would be deleted in R2. **Moved to R2:** its tests
   cover "different user → logged out, shown the normal form" and "`acceptAsSelf` from a
   different user → 403, client not linked", both with a capitalised invite.
4. **Nit: the same email is lowercased two or three times on the invite page, and the comment
   on line 143 says "already lowercase" right before a helper lowercases it again.** R1 rewrites
   that exact block of the `password` action (`signInExistingInvitedUser`), and R2 rewrites the
   load. **Moved to R1/R2:** tidy the comment and the repeat calls while rewriting them.
5. **Nit: `acceptAsSelf` checks "is anyone logged in?" before a helper that already handles
   it.** The check is needed so TypeScript knows `locals.user` exists, but nothing says so.
   **Moved to R2** (it edits this file): add a one-line comment.

**No action**

6. `resendInvite` still sends to old capitalised addresses. Mail delivery ignores capitals.
7. The "practitioner accepts with `acceptAsSelf`" test would have passed before E1 too. It fills
   an older gap; it isn't proof of the lowercase fix.

**Not part of this feature**

8. The "Add client" action doesn't check the email's format on the server, only that it isn't
   empty (`(app)/clients/+page.server.ts:39-41`). Not new. Put in the queue as its own item.

### E1 frontend review (13 Dec 2026)

Reviewed: `src/lib/components/utils/Input.svelte` and `src/lib/components/Clients/ClientForm.svelte`.
Nothing has been changed from it.

**Verdict:** no bugs. Leaving the new props out renders no attribute, so every other `Input` is
unchanged. The `'off' | 'on'` types match Svelte's own input types. The other `ClientForm` user
(`(app)/clients/[clientId]/+page.svelte:160`) passes `showEmail={false}`, so it isn't affected.
Accessibility is unchanged.

**Nits (none is a bug, and no later flow covers them)**

1. `autocorrect` only works in Safari, and Android keyboards may ignore `autocapitalize` on a
   `type="email"` box. Harmless: the backend's `normalizeEmail` fixes the email anyway, so this
   only makes the box look right on a phone.
2. Other email boxes don't have the props: `login/+page.svelte:98`, `Login/LoginForm.svelte:22`,
   `Calendar/DiscoveryCallDialog.svelte:114`, `utils/FeedbackDialog.svelte:66`. Out of E1's scope;
   better-auth already lowercases login emails. Could be added later for consistency.
3. `spellcheck="false"` and `autocomplete="off"` (so the browser doesn't fill in the
   practitioner's own email) could join these props later. Not needed for E1.

### R1 backend review (14 Dec 2026)

Reviewed: `src/routes/invite/[token]/+page.server.ts` (`isEmailNotVerifiedError`,
`markEmailVerifiedThroughInvite`, `signInExistingInvitedUser` and the `password` action),
`package.json`, `package-lock.json`. Nothing has been changed from it.

**Verdict:** no bugs and no security holes.
- In better-auth 1.7.0, `EMAIL_NOT_VERIFIED` from `signInEmail` is only thrown after the password
  check passes (`sign-in.mjs:332-339`). Nothing else configured here throws it. If
  `sendVerificationEmail` fails, better-auth logs it and still throws `EMAIL_NOT_VERIFIED`.
- `error.body.code` and the `APIError` class match what `authErrors.ts` already relies on.
- The first, failing call sets no cookie.
- The update by email hits the same row that better-auth looks up.
- Nothing is written without a correct password. The app's per-IP limit (30/min) still covers
  the form.
- The lock-file change is complete.

**For R1, now (pick any)**

1. **Low.** `package.json:34` has `"auth": "^1.6.23"`. That's better-auth's CLI, used only by
   `auth:schema` and never at runtime. It requires an exact `@better-auth/core` version, so a
   later `npm install` that moves it could install a second copy of core next to better-auth's.
   **Suggested:** pin `auth` to `1.7.0` too.
2. **Nit.** Plan item 4 asked for the comment to sit on the second `signInEmail` call and give
   the line number. It's on the helper, and names the file but not the line.
   **Suggested:** add the line numbers (`sign-in.mjs:332-339`).
3. **Nit.** The two `signInEmail` calls have the same body. A small `callSignInEmail(email,
   password, headers)` helper would remove the repetition. It's readable as it is.

**No action**

4. With `sendOnSignIn`, the first call waits for the stray verification email to send, so a slow
   email provider slows the accept a little. You accepted the stray email (question 2).
5. Marking the email verified also lets the person log in to their practitioner account on
   `/login`. `linkClientToUser` already does this today. R3 deals with the extra account.

**Added to "Tests for later"**

6. If the retry still fails with `EMAIL_NOT_VERIFIED` (the update matched no row), it goes
   through `describeAuthError` and the client is not linked.

### R2 backend review (14 Dec 2026)

Reviewed: R2's changes to `src/routes/invite/[token]/+page.server.ts` (`logOutDifferentAccount`,
the `load` change, the two lookup helpers no longer lowercasing, and the `acceptAsSelf` comment).
Nothing has been changed from it.

**Verdict:** nothing breaks R2.
- `signOut` inside `load` deletes the session row and expires both the session cookie and the
  cached `session_data` cookie. SvelteKit allows `cookies.set` in a server `load`, so the next
  request is logged out (the 5-minute cookie cache can't keep them in).
- Every caller passes a lowercase invited email.
- Coming back from Google with a different account logs them out once, with no loop, and
  `oauthError` still shows.
- No link in the app points at `/invite/…`, so hover preloading can't trigger the logout.
- The `RequestEvent` type is fine.

**For R2, now (pick any)**

1. **Low. The root layout still thinks they're logged in on that one response.** The root
   `+layout.server.ts` `load` runs in parallel with the page's and reads `locals.user` before our
   logout clears it.
   - **A:** the page comes back logged out but with `data.signedIn = true`. The footer feedback
     dialog then hides its email box, and sending feedback fails with "email is not a valid
     email address" until the next reload.
   - **B (rarer):** a practitioner with a `pending_plan` cookie opens an invite. The layout
     redirects to `/pricing` while the logout is still running. If the response is already
     built, the cookies may not be cleared. The session row is gone, but the cached cookie can
     show them as logged in for up to 5 minutes.

   **Possible fix:** do the logout where it runs before every `load`, for example a redirect
   back to the same invite URL right after `signOut`. That's option B from section 5c, as a
   small follow-up.
2. **Nit.** `loggedInUser` (`+page.server.ts:170`) still holds the old user after the logout.
   It isn't used after that point.

**Noted in Risks (accepted by design)**

3. **Logging someone out with a link.** Any practitioner can create a valid invite and send
   someone its link, which logs that person out on that browser. Image tags and iframes from
   other sites don't send the cookies, so they can't do it. Invalid, expired or used tokens don't
   log anyone out. It's a nuisance, not a takeover.

**Added to "Tests for later"**

4. A different-email session on the invite page is ended: the next request has no
   `locals.user`, and `data.signedIn` is false on that response (it isn't today, see item 1).

**Reverted after this review (14 Dec 2026):** the E1 tidy-ups (the helpers no longer
lowercasing, and the TypeScript comment in `acceptAsSelf`) were taken back out of R2. The two
helpers lowercase the invited email themselves again, as in E1. The findings above about the
logout still apply.

### R2 frontend review (14 Dec 2026)

Reviewed: `src/routes/invite/[token]/+page.svelte` (the "Wrong account" block removed). Nothing
has been changed from it.

**Verdict:** no problems in the frontend change.
- Nothing left over: `Button` and the `.form-title` / `.form-subtitle` / `.form-error` styles are
  still used elsewhere.
- `data.oauthError` still shows on the normal form, which is where someone lands after being
  logged out on their return from Google.
- The `{#if}` chain is correct: invalid invite → `loggedInAsMatch` → normal form.
- Nothing else in `src/` or `tests/e2e` uses `loggedInAsOther` or "Wrong account".

**For R2, now (outside the frontend files)**

1. **Low. An existing test will now fail.** `tests/integration/inviteActions.test.ts:126`, "shows
   the Join screen to the logged-in owner of the lowercase login", still checks
   `expect(data.loggedInAsOther).toBe(false)`, and the type at `:78` still has that field. The
   load no longer returns it, so the value is `undefined` and the check fails. **Suggested:**
   delete that line and the type field, either now or with the R2 tests in "Tests for later".

### Flow 4 backend review (15 Dec 2026)

Reviewed: `destination.ts`, `loginActions.ts`, `login/google/callback/+page.server.ts`, the new
`login/who-are-you/+page.server.ts`, `hooks.server.ts` and `+layout.server.ts`. Nothing has been
changed from it.

**Verdict:** nothing high-severity, and no redirect loops.
- A Google user can only get a practice through "I'm a practitioner". The only other places that
  create one are email Register and the emailed upgrade link.
- A faked `from=login` only sends someone who already has a client row to `/portal`.
- `hooks.server.ts`: every combination of practice / client row / page area was traced, with no
  loop. The extra client lookup only runs on practitioner-app pages when there's no practice.
- The double-click check (`23505` via `error.cause`) matches how drizzle reports it. Logging out
  inside the action clears the cookies. `user.image` is the Google photo.
- An email login by a client-only account keeps its session and goes to `/portal`.
- For a brand-new user, pricing → Google → question → "I'm a practitioner" ends on `/pricing`.

**For this flow, now**

1. **Fixed (15 Dec 2026). Medium. An existing client who buys a plan loses the plan.** `+layout.server.ts:41-46`.
   A logged-out client clicks "Buy" on `/pricing` → Register → Google. On the callback page,
   they're a client, so the layout uses up the cookie (they aren't a practitioner, so there's no
   redirect). Then "I'm a practitioner" → `/dashboard` never gets to `/pricing`. That's this
   feature's own case (a client becoming a practitioner too). **Suggested:** keep the cookie
   whenever there's no practice yet (`!isTherapist` alone), not only when there's no client row.
2. **Fixed (15 Dec 2026). Low. The `invited` action logs out an existing practitioner.**
   `login/who-are-you/+page.server.ts:76-84`. The page sends practitioners to `/dashboard`, but
   the action doesn't check. A stale tab or the back button posting "invited" would log a
   practitioner out and send them to the client login. **Suggested:** check
   `isAlreadyPractitioner` first and go to `/dashboard`.
3. **Low, your call.** `hooks.server.ts:106-119`. A login with neither row that opens a
   client-portal page (for example a Google user who closed the question tab, then followed an
   old portal link) is still logged out with "account removed", which isn't true for them. The
   plan kept the portal behaviour on purpose.
4. **Nit, gone with fix 1.** The extra client-row lookup in the layout was removed.

**Checked and not a problem**

5. The review said the callback sends a logged-out `role=Client` visitor to `/login`. It doesn't:
   `callback/+page.server.ts:31-33` sends them to `/login/client`.

**Added to "Tests for later"**

6. The double submit of "I'm a practitioner"; a logged-out POST to both actions; `from=login` vs
   `register` for a client-only Google account; the pricing cookie surviving callback → question
   → `/dashboard`; a client-only login opening `/dashboard` and landing on `/portal`.

### Flow 4 frontend review (15 Dec 2026)

Reviewed: `WhoAreYou.svelte` (new), `GoogleSignIn.svelte`, `login/+page.svelte`, the new
`login/who-are-you/+page.svelte`, `login/client/+page.svelte` and `pricing/+page.svelte`. Nothing
has been changed from it.

**Verdict:** nothing high-severity.
- On Register, the form and Google button only appear after "I'm a practitioner" (or with
  `?as=practitioner`).
- Switching tabs keeps the answer. After a failed sign-up the form stays open with its error.
- The cards post to `?/practitioner` / `?/invited`, with or without JS.
- `from` reaches the server from both tabs, and the client page sends none.
- Both pricing paths open the form directly.

**For this flow, now (pick any)**

1. **Low. Both cards can be clicked during one submit.** `WhoAreYou.svelte:43-60` with
   `enhance.ts:30-41`. Only the clicked button is disabled while it's sending. Someone who clicks
   "I'm a practitioner" and then "My practitioner invited me" runs both actions. "Invited" may not
   see the new practice yet and redirects to `/login/client?invited=1`, and whichever finishes
   last wins, so a new practitioner can end up on the client login. **Suggested:** disable both
   cards while the form is busy.
2. **Low (wording).** `login/+page.svelte:63`. "Your practitioner has already set up your
   account" isn't true: they have no login yet, and might try the client login with a password
   they never set. **Suggested:** "Your practitioner sends you an invite to join."
3. **Nit.** `login/who-are-you/+page.svelte:15`. The subtitle "Who are you? So we can take you to
   the right place" reads awkwardly, and here the question is only in the subtitle (on `/login`
   it's the title).
4. **Nit (accessibility).** `WhoAreYou.svelte:42`. The two cards aren't grouped under the
   question (`role="group"` + `aria-labelledby`), so screen readers hear two buttons without
   "Who are you?". `LoginLayout`'s title is a `div` (true before this flow too), so the new page
   has no heading.
5. **Nit (readability).** `login/+page.svelte:136,171`. The "Back" buttons reuse the
   `.other-role` class, named for the "Client? Log in here" line.

**Already the case before this flow (not new)**

6. After a successful sign-up, the redirect to `/login?checkEmail=1` keeps the filled form under
   the "Check your email" banner.
7. A sign-up error also shows in the Log in tab's form, because both read `form.message`.

**Handled by later flows**

8. Homepage and nav links still go to the cards, without `as=practitioner`. That's intended; P2
   adds the homepage wording.

### Flow 5 frontend review (15 Dec 2026)

Reviewed: `InvitedClientHint.svelte` (new), and its use in `Hero.svelte`, `PricingSection.svelte`
and `CtaBand.svelte`. Nothing has been changed from it.

**Verdict:** nothing high-severity. The link goes to `/login/client` (exists). Text alignment
follows each section (left, centred on mobile, centred in the CTA band). Muted text contrast is
fine: `--text-secondary` is 6.6–7.3:1 on all three backgrounds. Wording is conditional ("Invited
by…?"), so it doesn't mislead people who weren't invited. An expired invite is already explained
on the invite page ("Ask your practitioner to resend it").

**For this flow, now (pick any)**

1. **Low (contrast).** `InvitedClientHint.svelte:18-21`. The "Client login" link
   (`--text-link`, #B8560B) is 14px bold, so it needs 4.5:1. It gets 4.1–4.4:1 on the Hero and
   CTA band gradient (`--beige-200`/`--beige-300`). It only passes on Pricing (4.56:1).
   **Suggested:** use `--text-link-hover` (#8F4208, about 6.1:1) for this link, or make it bigger.
2. **Low (accessibility).** `InvitedClientHint.svelte:18-21`. The link is told apart from the
   text around it by colour only: `base.css` removes underlines, and amber against
   `--text-secondary` is 1.6:1 (WCAG 1.4.1 asks for 3:1 or another cue). Bold helps a bit.
   **Suggested:** `text-decoration: underline` on the link. `.plans-link` and the login
   `.other-role` links use the same pattern, but that was already the case.
3. **Low (wording).** `InvitedClientHint.svelte:6-7`. The bold "Client login" link draws the eye
   more than the instruction. An invited client who hasn't joined yet has no account, so they can't
   log in there. Then the client page footer says "If your account doesn't exist, ask your
   practitioner to send you an invite", which confuses someone who already has one.
   **Suggested:** label it "Already joined? Log in". Or link to `/login/client?invited=1` so the
   Flow 4 banner repeats "tap the button in your invite email". The banner is slightly odd for
   clients who have already joined, though.
4. **Nit (layout).** `PricingSection.svelte:18-22`. Two small lines are stacked, the hint
   (14px, muted) then `.plans-link` (15px, dark), and each ends in a bold amber link. "Client
   login" and "See plans" read as a pair of similar links, 12px + 18px apart. **Suggested:**
   optional. Leave it, or add a bit more space above `.plans-link` so the hint clearly belongs to
   the button.
5. **Nit (layout).** `Hero.svelte:27`. The hint sits between the buttons and the `.facts` pills
   (12px above, 18px below), so the practitioner selling points move down. At up to 560px wide
   the line wraps onto two lines on most screens. Fine as it is. Only listed because the Hero is
   the first thing people see.

**Handled by later flows / not this flow**

6. People who don't read the hint still reach `/login?tab=register`. P1 (Flow 4) catches them
   there, P3 warns at sign-up and P4 adds the line to the invite email. Nothing to do here.
7. `Hero.svelte:191` blank line before `</style>`: this was already the case (prettier), not new.
