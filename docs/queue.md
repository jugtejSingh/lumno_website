# Work queue

Updated 2026-12-26.

## In progress

- Fix bugs in `docs/bugs.md`, one by one from the top. Now: #1 (late cancel, no warning): fee modal, option (a). Minimal backend done and reviewed (`?/cancelFee` action → GET cancel-fee API), reviewed. Frontend (fee modal) done and reviewed, waiting for your test/commit. Then #2

## Up next

## Done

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
