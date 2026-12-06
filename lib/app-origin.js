export function appOrigin(env = process.env) {
  const host =
    env.VERCEL_ENV === "production"
      ? env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL
      : env.VERCEL_URL;
  return new URL(
    env.APP_URL ||
      (host ? `https://${host}` : `http://localhost:${env.PORT || 3100}`),
  ).origin;
}
