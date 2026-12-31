# Work queue

Updated 2026-12-31.

## In progress

- Bug #21: errors stay on screen after they're fixed or the dialog is closed (all 7 spots in one go; option A: each dialog/form keeps and clears its own error; written and reviewed; waiting for your review)

## Up next

- #21 review notes (you decide): Add client dialog still shows the page-level form.message (stays after reopen; invite-bounce and resend errors show in a fresh dialog); portal phone still says "with country code" when one is picked, and pasting "+91 …" with India picked saves +9191…; Feedback reopen also wipes subject and message; client detail tab switch hides the invite link (only way to reach a bounced client) and the edit-form name error still stays; portal phone input hides any form.message (e.g. timezone); settings partial-window error only clears when that field is edited; phone cursor jumps to the end when a letter is stripped

- #20 review notes (you decide): ESLint fails on the bare `form;` line in login/+page.svelte:31 (fix: `void form;`, or set the tab from each form's enhance callback instead of an $effect); without JavaScript a sign-up error lands on the Log in tab (existed before); Google sign-in errors show in the email form's error spot

- #19 review notes (you decide): if the reload right after posting fails (network drops), the error page shows even though the post saved; the `untrack(...)` first copy of posts is now redundant (copied twice on load, harmless)

## Done

- Bug #20 fixed: login and register errors show only on their own tab

- Bug #19 fixed: a new community post shows in the feed straight away
- Bug #18 fixed: specialties split on commas on screen straight away; "tag" wording renamed
