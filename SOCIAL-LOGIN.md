# Google and Apple sign-in setup

Both buttons appear in login and signup. Until credentials are configured they explain that email sign-in is available instead. Never send secrets in chat or commit them. Copy `.env.example` to `.env` and fill it in locally. Restart the server after changing configuration.

## Google (works locally)

1. Create/configure a project in Google Cloud, set up the OAuth consent screen, and add test users while the app is in testing.
2. Create an OAuth **Web application** client.
3. Register the exact authorized redirect URI: `http://localhost:3100/api/auth/google/callback`.
4. Set `APP_URL=http://localhost:3100`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET` in `.env`.
5. Restart and use `http://localhost:3100` for testing. If you begin at 127.0.0.1, the sign-in route redirects to the configured origin first.

Google documentation: https://developers.google.com/identity/openid-connect/openid-connect

## Apple (requires an HTTPS domain)

Apple does not support localhost or an IP address as a web return URL. Activate this integration after a domain and HTTPS hosting are available; no tunnel or public exposure is created by this application.

1. In your Apple Developer account configure a Sign in with Apple-enabled primary App ID, associated Services ID, domain, and return URL.
2. Set the return URL to `https://YOUR-DOMAIN/api/auth/apple/callback`.
3. Create the corresponding Sign in with Apple private key. Store the `.p8` file outside the repository.
4. Set `APP_URL` to the HTTPS site origin, `APPLE_CLIENT_ID` to the Services ID, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_PRIVATE_KEY_PATH` to the key file's absolute path.
5. Update Google's registered return URL and deployment settings to match the new origin too. Configure a TLS reverse proxy to the local Node listener when deploying.

Apple documentation: https://developer.apple.com/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple
Return URL requirements: https://developer.apple.com/documentation/signinwithapple/configuring-your-webpage-for-sign-in-with-apple

## Behavior and security

The server exchanges authorization codes and verifies signed ID tokens using provider keys, issuer, audience, expiry, and nonce checks. Google uses PKCE. Flows are bound to a short-lived HttpOnly browser cookie and one-time database state. Apple POST callbacks use a Secure/SameSite=None state cookie on HTTPS. Normal sessions use HttpOnly/SameSite=Lax cookies and Secure on HTTPS.

Social signup creates rider accounts only. Identities are keyed by provider and subject. An existing email is never automatically linked, including coach accounts; those users must use their original login method. An explicit authenticated account-linking flow can be added later. Social accounts have no password until a separate password-setting workflow is implemented. Apple's private relay emails are supported. Names from the first Apple callback are stored as display names only, never used for authorization.

Local automated tests cover signed-token verification, state/cookie binding, nonce and audience rejection, unverified email rejection, account takeover prevention, repeated sign-in, cancellation, and unavailable providers. Real provider sign-in still needs your configured credentials and, for Apple, HTTPS deployment.
