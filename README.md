# Sherpa Cycling — Ashish Sherpa

A responsive coaching website built with **Next.js 16, React 19, TypeScript, Zod, SWR, and SQLite**. Includes rider accounts, coaching requests, private messages, Google/Apple sign-in support, and a protected coach workspace.

## Run locally

Requires Node.js 22.13 or later. From this folder:

```powershell
npm ci
npm run build
npm start
```

Open http://localhost:3100. For development with live updates, use `npm run dev` instead of build/start. Alternatively double-click `Start-Website.cmd`, which builds and starts the production app. The server binds to this computer only; the responsive design supports phones, but a phone cannot reach this computer's localhost address.

## Coach account

```powershell
powershell -ExecutionPolicy Bypass -File scripts/create-admin.ps1
```

Enter the coach email and a password of at least 12 characters, then use the normal login. Repeating the script for that email resets its password. There are no default admin credentials. Website registration creates rider accounts only.

The coach can create/edit packages, features, prices, billing periods, offers and publication status; approve/decline/complete requests; and message every rider. Plan selection records interest and does not collect payment. Open message threads refresh every 15 seconds; older messages can be loaded in batches of 100. Email notifications are not configured.

## Architecture

| Layer | Implementation |
| --- | --- |
| Pages and routing | Next.js App Router, server-rendered public content and plan cards, authenticated dashboard route |
| Interactive UI | React components with TypeScript; auth dialog loaded on demand |
| Data fetching | SWR caching, deduplication, focus refresh, and message polling |
| API | Next.js API adapter in `pages/api/[...path].ts`; typed handlers in `lib/api.ts` |
| Validation | Shared Zod schemas in `lib/validation.ts` |
| Persistence | Existing SQLite database, WAL mode, parameterized queries and indexes in `lib/db.ts` |
| Authentication | Asynchronous scrypt password verification, HttpOnly sessions, server-side role and ownership checks |
| Social login | Existing tested OAuth/OpenID Connect module using `jose`; see [SOCIAL-LOGIN.md](SOCIAL-LOGIN.md) |
| Assets | Next Image responsive AVIF/WebP generation; bundled fonts; SVG favicon |

The API adapter preserves the Node request stream for Apple's form-post callback and bounded body reads. Server Components do not expose database or secrets to browser bundles. Styling remains in `app/globals.css`, retaining the established visual identity without adding a second styling framework.

## Data compatibility

The modernization reuses `data/coaching.sqlite` without recreating tables or deleting records. Existing password hashes, users, sessions, plans, requests, messages and social identities continue to work. New indexes and the persistent login-attempt table are additive. Database calls live behind `lib/db.ts` / `lib/api.ts`, allowing a deliberate future PostgreSQL migration.

Back up the data folder while the application is stopped. The database, credentials, private keys, logs, dependencies and build output are excluded from Git. `.env.example` contains configuration names only.

## Checks

```powershell
npm run typecheck
npm test
npm run build
npm run format:check
npm run test:production
```

Tests run against temporary databases and cover account workflows, plan management, message ownership, authorization, OAuth token verification, browser state binding, nonce/audience checks, and account takeover prevention. Real Google/Apple sign-in requires your credentials; Apple requires an HTTPS domain. The API test harness runs the same handler as Next.js.

`test:production` requires a completed build and repeats the workflows against the actual Next.js server, including server-rendered pages and protected-dashboard redirects. A compatibility test verifies legacy accounts, hashes, sessions and custom packages. GitHub Actions runs these checks on pushes and pull requests.

## Customer review and deployment

Package prices/features are illustrative and marked as samples. Ashish's biography, credentials, portrait, contact information and policies still need approved content. The bundled cycling photo is illustrative, not Ashish: https://images.unsplash.com/photo-1517649763962-0c623066013b.

For deployment use a Node host with durable SQLite storage or migrate to a managed database. Set `APP_URL`, HTTPS and provider callback URLs, configure backups, recovery/email-verification flows, monitoring and approved business policies. Do not deploy this SQLite version to an ephemeral filesystem. No payment processing, training-platform integrations or public deployment are included.

Source repository: https://github.com/abhimanyuthakur98/CyclingCoachWebsite.
