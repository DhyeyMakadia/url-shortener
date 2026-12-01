# URL Shortener Guide

## To generate your secret key run this command in your terminal
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

# Prisma 8 – Migration Guide

## 1. Local Development

Whenever you make changes to the Prisma contract/schema, run the following commands in order:

**Step 1: Generate contract artifacts**

```bash
npx prisma contract emit
```

**Step 2: Create a migration**

```bash
npx prisma migration plan --name <migration_name>
```

**Step 3: Review a migration**

```bash
npx prisma migration show <migration-directory>
```

**Step 4: Apply the migration**

```bash
npx prisma db migrate
```

**Note:** Review the generated migration before applying it.

---

## 2. Staging / Production

Do not generate new migrations in staging or production.

Use the migration files committed to the repository.

Run:

```bash
npx prisma db migrate
```

This applies all pending migrations to the configured database.

---

## 3. Quick Reference

| Environment | Commands                                            |
| ----------- | --------------------------------------------------- |
| Local       | `npx prisma contract emit`                          |
| Local       | `npx prisma migration plan --name <migration_name>` |
| Local       | `npx prisma migration show <migration_directory>`   |
| Local       | `npx prisma db migrate`                             |
| Staging     | `npx prisma db migrate`                             |
| Production  | `npx prisma db migrate`                             |

**Important:**

- Always commit generated migration files to Git.
- Ensure migrations are reviewed before merging.
- Run migrations before deploying the updated application.
