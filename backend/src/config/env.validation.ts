const REQUIRED = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const

/** Fails fast at startup when mandatory configuration is missing. */
export function validateEnv(config: Record<string, unknown>) {
  const missing = REQUIRED.filter((name) => !config[name])
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')} (see .env.example)`)
  }
  return config
}
