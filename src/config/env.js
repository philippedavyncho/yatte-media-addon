export const env = Object.freeze({
  port: Number.parseInt(process.env.PORT || '7000', 10),
  host: process.env.HOST || '0.0.0.0',
  tmdbToken: process.env.TMDB_API_READ_ACCESS_TOKEN || '',
  tmdbLanguage: process.env.TMDB_LANGUAGE || 'fr-FR',
  publicMode: process.env.PUBLIC_ADDON_MODE !== 'false',
  allowPrivateServer: process.env.ALLOW_PRIVATE_SERVER_URL === 'true',
  trustProxy: process.env.TRUST_PROXY === 'true',
  requestsPerMinute: Number.parseInt(process.env.REQUESTS_PER_MINUTE || '300', 10),
  serverTimeoutMs: Number.parseInt(process.env.YATTE_SERVER_TIMEOUT_MS || '4000', 10),
});

export function validateEnv(config = env) {
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error('PORT doit être compris entre 1 et 65535');
  if (!Number.isInteger(config.serverTimeoutMs) || config.serverTimeoutMs < 250 || config.serverTimeoutMs > 30000) throw new Error('YATTE_SERVER_TIMEOUT_MS doit être compris entre 250 et 30000');
  if (!Number.isInteger(config.requestsPerMinute) || config.requestsPerMinute < 30 || config.requestsPerMinute > 10000) throw new Error('REQUESTS_PER_MINUTE doit être compris entre 30 et 10000');
}
