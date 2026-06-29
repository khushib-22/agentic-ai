---
name: db-schema
domain: backend
description: Prisma schema modeling, migrations, seeding, and indexing conventions. Use when adding or changing database models or relations.
owner_agents: [db-agent]
---

# Skill: Database Schema

Stack: PostgreSQL + Prisma. Schema at `prisma/schema.prisma`, migrations in
`prisma/migrations` (from `project.yaml`). Table names are `snake_case`.

## Modeling rules

1. **Every model has** `id`, `createdAt`, `updatedAt`. Use `cuid()` ids (sortable-ish,
   collision-safe, not enumerable like autoincrement).
2. **Map names explicitly.** Prisma models are PascalCase; DB tables/columns are
   snake_case via `@@map` / `@map`. Keeps the DB clean and the code idiomatic.
3. **Index every foreign key and every column you filter or sort on.** Postgres does
   not auto-index FKs.
4. **Soft-delete only when required** by the domain (`deletedAt DateTime?`); otherwise
   delete for real and rely on backups.
5. **Money is `Decimal`, never `Float`.** Timestamps are `DateTime @db.Timestamptz(3)`.

## Model template

```prisma
model Post {
  id        String   @id @default(cuid())
  title     String   @db.VarChar(200)
  body      String
  published Boolean  @default(false)
  authorId  String   @map("author_id")
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())     @map("created_at") @db.Timestamptz(3)
  updatedAt DateTime @updatedAt          @map("updated_at") @db.Timestamptz(3)

  @@index([authorId])
  @@index([published, createdAt])   // composite for "published feed, newest first"
  @@map("posts")
}
```

## Migration workflow

All Prisma scripts pass `--schema=src/prisma/schema.prisma` because the schema lives inside
`server/src/prisma/` (not at the server root). Always use the `npm run prisma:*` aliases
— they embed the correct path automatically.

```bash
# Dev: edit schema.prisma, then create + apply a named migration
npm run prisma:migrate -- --name add_post_published_flag
# expands to: npx prisma migrate dev --schema=src/prisma/schema.prisma --name ...

# Generate the Prisma client after any schema change
npm run prisma:generate
# expands to: npx prisma generate --schema=src/prisma/schema.prisma

# Open Prisma Studio to inspect data locally
npm run prisma:studio
# expands to: npx prisma studio --schema=src/prisma/schema.prisma

# Run all seeders
npm run prisma:seed:all
# expands to: node src/prisma/seeders/index.js

# Production / CI: apply committed migrations (NEVER migrate dev in CI)
npx prisma migrate deploy --schema=src/prisma/schema.prisma
```

Rules:
- **One migration = one logical change.** Name it descriptively.
- **Never edit an applied migration.** Roll forward with a new one.
- **Review the generated SQL** for destructive ops (column drops, type changes) before
  committing. Destructive changes on populated tables need a backfill plan.
- **Schema path:** always `src/prisma/schema.prisma` relative to the `server/` root.
  This matches the `--schema` flag in every `prisma:*` script.

## Seeding

```ts
// prisma/seed.ts — idempotent: safe to run repeatedly
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();

async function main() {
  await db.user.upsert({
    where: { email: "demo@example.com" },
    update: {},
    create: { email: "demo@example.com", name: "Demo" },
  });
}
main().finally(() => db.$disconnect());
```

Seeders live at `server/src/prisma/seeders/`. The entry point is `index.ts` (TS default;
`index.js` when the spec uses JS) which imports and runs each individual seeder.

Run via: `npm run prisma:seed:all` (expands to `node src/prisma/seeders/index.js` or
`tsx src/prisma/seeders/index.ts` depending on the stack).

## Checklist before done

- [ ] `id` + `createdAt` + `updatedAt` on the model.
- [ ] `@@map` / `@map` to snake_case.
- [ ] Indexes on FKs and query/sort columns.
- [ ] Migration created with a descriptive name; generated SQL reviewed.
- [ ] `prisma generate` run so the client types are current.
- [ ] Seed updated if the model is needed for local/demo data.
