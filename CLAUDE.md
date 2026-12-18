# therapist_website

## Database schema changes

The app is in prod. Schema changes go through migrations: `npm run db:generate`
to create a migration file after editing the schema, `npm run db:migrate` to
apply it. Do not use `db:push` anymore.

## Docs

All new `.md` files (plans, design notes, specs) go in `docs/`, never the repo root.

## Feature workflow

Build features one stage at a time, stopping for user review after each stage before moving to the next:

1. **Database changes only** → stop for review
2. **Backend** → stop for review
3. **Frontend** → stop for review
4. **Done**
