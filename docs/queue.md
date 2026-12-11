# Work queue

## In progress

- [ ] Mixed photo + video posts (up to 4 items, 30 MB total per post) + media viewer modal.
      Plan: `docs/mixed_media_posts_plan.md` (revision 2), approved
  - [ ] Stage 1: database (drop the one-video-per-post index) — reviewed, waiting for commit
  - [ ] Stage 2: backend — waiting for Stage 1 commit
  - [ ] Stage 3: frontend (composer, video tiles, MediaViewer modal)

## Up next

_(nothing)_

## Done

- [x] Rewrite global `~/.claude/CLAUDE.md` with the new workflow (plan: `docs/claude_md_workflow_plan.md`)
- [x] Block `.env` reads in `~/.claude/settings.json`
