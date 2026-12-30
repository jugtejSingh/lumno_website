# Work queue

Updated 2026-12-31.

## In progress

- Bug #20: login error shows on the Register form (option A: remember which tab the error came from, login/+page.svelte only; written and reviewed; waiting for your review)

## Up next

- #20 review notes (you decide): ESLint fails on the bare `form;` line in login/+page.svelte:31 (fix: `void form;`, or set the tab from each form's enhance callback instead of an $effect); without JavaScript a sign-up error lands on the Log in tab (existed before); Google sign-in errors show in the email form's error spot

- #19 review notes (you decide): if the reload right after posting fails (network drops), the error page shows even though the post saved; the `untrack(...)` first copy of posts is now redundant (copied twice on load, harmless)

## Done

- Bug #19 fixed: a new community post shows in the feed straight away
- Bug #18 fixed: specialties split on commas on screen straight away; "tag" wording renamed
