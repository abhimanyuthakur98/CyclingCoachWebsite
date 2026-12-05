# Sherpa Cycling — Ashish Sherpa

A local-first coaching website with a responsive public site, rider registration/login, coaching package requests, private coach/rider messages, and a protected coach workspace. Built with Node.js, SQLite, and plain HTML/CSS/JavaScript; install the JWT verification dependency once with `npm install`.

## Run locally

Requires Node.js 22.13 or later (tested on 22.18). Run `npm install` once, then `npm start` from this folder, then open http://localhost:3100. Alternatively double-click `Start-Website.cmd`. Keep the terminal running; Ctrl+C stops the server. The server binds only to this computer's loopback interface.

## Set up the coach account

Run `powershell -ExecutionPolicy Bypass -File scripts/create-admin.ps1` and enter the coach email and a password of at least 12 characters. Then use the site's normal Log in button. Coach accounts show a **Coach workspace** button. Running the script again for the same email resets its password. There are no default admin credentials. Registration on the website creates rider accounts only.

The workspace supports creating/editing packages, price and billing period, feature lists, offer labels, publishing/unpublishing, reviewing requests, updating request status, and private messages to every registered rider. A plan request records interest; it does not collect payment or constitute a paid subscription. Messages are refreshed manually and have no email notifications.

## Data and development

- `server.js`: HTTP API, authorization, database schema, and seed packages.
- `public/index.html`: marketing content, forms, and page structure.
- `public/style.css`: responsive visual system.
- `public/app.js`: rider and coach interfaces.
- `data/coaching.sqlite`: persistent local data, ignored by Git. Back up the entire data folder while the server is stopped. Never commit customer data.
- `npm test`: isolated API integration tests; does not touch the normal database.

Passwords are salted and hashed using scrypt. Sessions are random, expiring, HttpOnly/SameSite cookies. Server checks protect admin actions and message ownership. Authentication attempts are rate-limited. Same-origin checks protect browser mutations. Submitted content is escaped before rendering.

## Content for customer review

The three seed packages, INR prices, features, and offer labels are illustrative and visibly labelled. Confirm them with Ashish. His biography, credentials, portrait, contact information, and business policies still need approved content. No testimonials, performance claims, or credentials have been invented.

The hero uses a bundled Unsplash photograph (illustrative cycling imagery, not Ashish): https://images.unsplash.com/photo-1517649763962-0c623066013b. Typography uses Google Fonts with local font fallbacks. Replace the photograph with customer-approved imagery before publication.

## Before public deployment

This version is intentionally local. Choose a Node hosting environment with durable disk for SQLite, or migrate the data layer to a managed database. Configure HTTPS, secure cookies, trusted origin/host configuration, a production authentication limiter and password recovery/email verification, backups, monitoring, privacy/terms and consent requirements, and approved coach content. Review security before exposing real customer accounts. Payments, training-platform integrations, automated email, workout calendars, and notification delivery are not included. They can be added as separate modules after scope confirmation.

The repository was cloned from https://github.com/abhimanyuthakur98/CyclingCoachWebsite. The website runs locally; pushing its source to GitHub does not deploy it.

## Social sign-in and mobile support

See [SOCIAL-LOGIN.md](SOCIAL-LOGIN.md) to enable Google and Apple. Buttons are present but require provider configuration. Apple requires an HTTPS domain. The site includes mobile navigation, stacked dashboards and packages, touch-sized controls, responsive dialogs, and a branded SVG favicon.
