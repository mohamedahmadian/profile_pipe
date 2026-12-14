/**
 * Loads `.env` into process.env. It must be the first import of main.ts so that values read while
 * decorators are evaluated (e.g. MAX_UPLOAD_MB for the upload interceptor) are already available.
 */
try {
  process.loadEnvFile()
} catch {
  // .env is optional when variables are provided by the environment
}
