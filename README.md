# URL Shortener

A URL shortener built with **NestJS**, **PostgreSQL**, and **Prisma ORM 8**.

## Features

- Create short URLs from valid HTTP/HTTPS URLs.
- Generate unique 7-character Base62 short codes.
- Use FF1-based transformation with an application secret key.
- Handle duplicate original URLs by returning the existing short URL.
- Redirect short URLs to their original destinations.
- Support URL expiration and deactivation.
- Support secret-key versioning and rotation.
- Validate incoming requests using DTOs.
- Protect API endpoints with rate limiting.
- Provide API documentation through Swagger, protected by Basic Authentication.

## Prerequisites

Make sure you have the following installed:

- Node.js
- npm
- PostgreSQL 15 or later

The project uses Prisma ORM 8. Refer to the Prisma migration guide below for its migration workflow.

## Installation

Clone the repository:

```bash
git clone <repository-url>
cd url-shortener
```

Install dependencies:

```bash
npm ci
```

## Environment Configuration

Create a `.env` file in the project root.

Use `.env.example` as a reference for the required variables.

### Generate a secret key

Generate a cryptographically secure 32-byte secret key using:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The command generates a 64-character hexadecimal key.

Generate a separate key for each key version.

### Environment variables

Configure the following variables in your `.env` file:

| Variable              | Description                                                      |
| --------------------- | ---------------------------------------------------------------- |
| `PORT`                | Application port. Defaults to `3000`.                            |
| `BASE_URL`            | Base URL used when generating short URLs.                        |
| `DATABASE_URL`        | PostgreSQL pooled connection URL.                                |
| `DIRECT_URL`          | Direct PostgreSQL connection URL, used by Prisma CLI operations. |
| `SECRET_KEY_V1`       | Secret key for version 1.                                        |
| `SECRET_KEY_V2`       | Secret key for version 2, when configured.                       |
| `CURRENT_KEY_VERSION` | Identifies the active secret key version.                        |
| `SWAGGER_URL`         | Swagger documentation route.                                     |
| `SWAGGER_USERNAME`    | Username for Swagger Basic Authentication.                       |
| `SWAGGER_PASSWORD`    | Password for Swagger Basic Authentication.                       |

Example configuration:

```dotenv
PORT=3000
BASE_URL=http://localhost:3000

DATABASE_URL="postgresql://user:password@localhost:5432/mydb"
DIRECT_URL="postgresql://user:password@localhost:5432/mydb"

SECRET_KEY_V1=<64-character-hex-key>
CURRENT_KEY_VERSION=1

SWAGGER_URL=/api/docs
SWAGGER_USERNAME=your_admin_username
SWAGGER_PASSWORD=your_strong_random_password
```

Add additional versioned secret keys when required.

**Important security considerations:**

- Never commit `.env` or expose secret keys in source control.
- Keep `.env.example` populated with placeholders, not real credentials.
- Use different secret keys for different environments.
- Use HTTPS in staging and production.
- Do not remove an older secret key while existing URLs still depend on it.

## Database Setup

Create a PostgreSQL database and configure `DATABASE_URL` and `DIRECT_URL` in your `.env` file.

After configuring the database, apply the committed migrations:

```bash
npx prisma db migrate
```

To verify that the database schema matches the Prisma contract:

```bash
npx prisma db verify
```

## Running the Application

### Development

```bash
npm run start:dev
```

The application starts in watch mode.

### Production

Build the application:

```bash
npm run build
```

Start the production build:

```bash
npm run start:prod
```

## API Documentation

Swagger documentation is available at:

```text
/api/docs
```

Swagger is protected by Basic Authentication. Use the credentials configured through `SWAGGER_USERNAME` and `SWAGGER_PASSWORD`.

The API documentation also exposes JSON and YAML document endpoints under the configured Swagger URL.

## API Endpoints

| Method | Endpoint          | Description                            |
| ------ | ----------------- | -------------------------------------- |
| `POST` | `/api`            | Create a short URL.                    |
| `POST` | `/api/verify`     | Verify a stored short URL code.        |
| `GET`  | `/api/app/health` | Check application and database health. |
| `GET`  | `/:code`          | Redirect to the original URL.          |

### Create a short URL

**Endpoint:** `POST /api`

Request body:

```json
{
  "url": "https://example.com/some-long-url"
}
```

### Verify a short URL code

**Endpoint:** `POST /api/verify`

Request body:

```json
{
  "code": "aB12xYz"
}
```

### Health check

**Endpoint:** `GET /api/app/health`

Use this endpoint to check whether the application and database are available.

### Redirect

**Endpoint:** `GET /:code`

Opening a valid short URL redirects the user to its original destination.

## Prisma 8 – Migration Guide

### 1. Local Development

Whenever you make changes to the Prisma contract/schema, run the following commands in order.

**Step 1: Generate contract artifacts**

```bash
npx prisma contract emit
```

**Step 2: Create a migration**

```bash
npx prisma migration plan --name <migration_name>
```

**Step 3: Review the generated migration**

```bash
npx prisma migration show <migration-directory>
```

**Step 4: Apply the migration**

```bash
npx prisma db migrate
```

**Important:** Always review the generated migration before applying it.

### 2. Staging / Production

Do not generate new migrations in staging or production.

Use the migration files committed to the repository.

Run:

```bash
npx prisma db migrate
```

This applies all pending migrations to the configured database.

### 3. Quick Reference

| Environment | Command                                             |
| ----------- | --------------------------------------------------- |
| Local       | `npx prisma contract emit`                          |
| Local       | `npx prisma migration plan --name <migration_name>` |
| Local       | `npx prisma migration show <migration_directory>`   |
| Local       | `npx prisma db migrate`                             |
| Staging     | `npx prisma db migrate`                             |
| Production  | `npx prisma db migrate`                             |

### Migration Best Practices

- Always commit generated migration files to Git.
- Review migrations before merging them.
- Apply migrations before deploying the updated application.
- Never modify an already-applied migration to introduce a new schema change. Create a new migration instead.
- Keep the Prisma contract and generated artifacts in sync.
- Take appropriate database backups before production migrations.

## Secret Key Rotation

The application supports versioned secret keys.

For example, when rotating from version 1 to version 2:

1. Generate a new secret key and configure `SECRET_KEY_V2`.
2. Update `CURRENT_KEY_VERSION` to `2`.
3. Deploy the updated configuration and application.
4. New short URLs will use version 2.
5. Existing short URLs continue to use their stored `keyVersion` and corresponding historical secret key.

**Important:** Keep older secret keys available as long as records created with those keys still exist. Removing a required historical key can prevent the application from verifying or processing those short codes.

## Testing

Run the unit tests:

```bash
npm test
```

Run unit tests in watch mode:

```bash
npm run test:watch
```

Run tests with coverage:

```bash
npm run test:cov
```

Run end-to-end tests:

```bash
npm run test:e2e
```

## Production Deployment Checklist

Before deploying:

- [ ] Configure production environment variables.
- [ ] Configure production PostgreSQL connection URLs.
- [ ] Ensure all required secret keys are available.
- [ ] Set the correct `CURRENT_KEY_VERSION`.
- [ ] Configure strong Swagger credentials.
- [ ] Ensure HTTPS is enabled.
- [ ] Apply pending database migrations.
- [ ] Build the application.
- [ ] Start the production application.
- [ ] Verify the health endpoint.
- [ ] Test URL creation and redirection.

## License

This project is licensed under the Apache License 2.0.

You may use, modify, and distribute this software in accordance with the terms of the license.

See the [LICENSE](LICENSE) file for the complete license text.

For more information, visit the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) official page.

### Redis (optional)

- `REDIS_URL` empty or not set: single-instance mode. Run only one instance.
- `REDIS_URL` set: multi-instance mode. Required before scaling horizontally.
