# Plan: rewrite global CLAUDE.md with the new workflow

## Goal (as I understood it)

Replace `~/.claude/CLAUDE.md` (global, applies to every project) with a new version that
describes how we work together: a task queue, plan-first with questions and pros/cons,
step-by-step stages (DB → backend → frontend), a review agent after each stage, no reading
`.env`, and plans written to `docs/` instead of the CLI. Remove anything old that conflicts.

## What changes

| File | Change |
|---|---|
| `~/.claude/CLAUDE.md` | Rewritten from scratch (draft below) |
| `~/.claude/settings.json` | *Only if you say yes to Q5:* add a deny rule so `.env` can't be read |

Nothing in this repo's code changes. The project `CLAUDE.md` (migrations rule, `docs/` rule)
doesn't conflict, so I'd leave it alone.

### What I'm removing from the current global file, and why

- **"Plan before writing code"** — mostly kept in spirit, but it says to give the plan *in the
  turn* (in the CLI). That conflicts with "plans go in a `.md` file in `docs/`", so it's
  replaced by the new, stricter planning section.
- **"Write verbose, readable code"** — no conflict with the new flow. I'd **keep it**
  unchanged (see Q8).

---

## Questions before I write it

**Q1. How should the queue be shown?**
- (a) Full queue at the top of every reply — always visible, but noisy for short replies.
- (b) Only when it changes (item added / finished) — less noise, but you may lose track.
- *Recommendation: (b).*

**Q2. Who runs migrations after you've reviewed the DB code?**
- (a) I run `npm run db:migrate` once you explicitly say "go" — faster.
- (b) You always run it yourself — maximum control over prod.
- *Recommendation: (a), but only on an explicit "run it" from you, never implied.*

**Q3. You said the review agent reviews "everything in the commit". Who commits, and when?**
- (a) I don't commit; the agent reviews the uncommitted diff for that stage. You commit after
  your own review. — You keep full control of git history.
- (b) I commit at the end of each stage, the agent reviews that commit. — Clean per-stage
  diffs, but commits happen before your review.
- *Recommendation: (a).* Note: right now there are already uncommitted community-media
  changes in the tree, so with (a) the agent should be told which files belong to the stage.

**Q4. After the review agent reports, should I fix the findings?**
- (a) No — I just give you the report; you decide what gets fixed. 
- (b) I fix clear bugs automatically, and only flag judgement calls.
- *Recommendation: (a)*, since you review everything anyway.

**Q5. How strictly should `.env` be blocked?**
- (a) Rule in CLAUDE.md only — simple, but relies on me following it.
- (b) CLAUDE.md rule **plus** a `deny` permission in `~/.claude/settings.json`
  (`Read(**/.env)`, `Read(**/.env.*)` with `.env.example` still allowed) — the harness
  physically blocks it, even if I slip up. Shell commands like `cat .env` can't be fully
  covered by deny rules, so the CLAUDE.md rule is still needed.
- *Recommendation: (b).*

**Q6. Does everything need a plan doc, or only changes?**
- (a) Every action, including answering a question or reading files.
- (b) A plan doc for anything that changes files, runs migrations, installs packages, or runs
  commands with side effects. Pure questions and read-only investigation (reading code to
  *write* a good plan) don't need one.
- *Recommendation: (b)* — otherwise I can't look at the code before planning.

**Q7. Plan file naming**
- (a) One file per feature (e.g. `docs/community_media_plan.md`), with a section per stage
  (DB / backend / frontend) added as we go — everything in one place.
- (b) One file per stage (`..._db_plan.md`, `..._backend_plan.md`) — smaller files.
- *Recommendation: (a).*

**Q8. Keep the existing "verbose, readable code" section as-is?** *Recommendation: yes.*

---

## Draft of the new `~/.claude/CLAUDE.md`

(Written assuming my recommendations; I'll adjust to your answers.)

```markdown
# Global instructions

## Work queue

- Keep a queue of the tasks we're working on. Show it whenever it changes
  (item added, started, or finished).
- If I ask something unrelated to the current task, add it to the queue, finish the
  current step, then answer it / do it. Questions about the current task get answered
  straight away.

## Plan first, always — and get approval

- Before doing anything that changes files, runs migrations, installs packages, or runs
  commands with side effects, write a plan and wait for my approval. Reading code to write
  the plan, and answering plain questions, don't need a plan.
- Plans go in a `.md` file in the current project's `docs/` folder (one file per feature,
  with a section per stage), never only in the CLI. In the CLI, just give the path and a
  one-line summary.
- Every plan contains:
  1. The goal as you understood it.
  2. **Questions for me** — anything ambiguous about what I meant. You are only as good as
     the instructions you get, so ask rather than assume.
  3. **Options with pros and cons** for different ways of doing the task, plus your
     recommendation.
  4. Files you'll create or change, and what each change does.
  5. Decisions you'd be making on my behalf, and risks.
- Don't start until I've answered the questions and approved the plan. Approval covers that
  plan only, not the next stage.

## Step by step: database → backend → frontend

- Work in stages, in this order: database, then backend, then frontend. One stage at a time
  until I say otherwise.
- For each stage: plan → my approval → write **all** the code for that stage → review
  agent → I review → next stage.
- Database stage: write the schema changes and generate the migration file, but **do not run
  the migration** until I've reviewed the code and explicitly told you to run it.
- Backend and frontend: write the whole stage before handing it to me; don't hand over
  half-finished pieces.

## Review agent after every stage

- When you've finished writing a stage's code, spawn a separate review agent over that
  stage's changes (the uncommitted diff, scoped to the files in this stage).
- It reports back with everything that is a bug, risky, or should be flagged. Give me that
  report; don't fix anything from it until I say which items to fix.
- Don't commit — I commit after my own review.

## Secrets

- Never read, print, grep, or source `.env` or any `.env.*` file. `.env.example` is fine.

## Write verbose, readable code

Prefer clear, explicit code over short, clever code. Fewer lines is not better if it's harder
to read.

- Use plain loops and named intermediate variables instead of nested comprehensions, chained
  `or` fallbacks, or one-liners that do several things at once.
- Pull a repeated or dense expression into a small, well-named helper function.
- Name things for what they do (`detect_file_type`, not `_sniff`; `clean_filename`, not an
  inline `PurePath(...).name[:255] or "file"`).
- Don't add machinery that isn't needed (e.g. `@lru_cache` on something that's only created
  once).
```
