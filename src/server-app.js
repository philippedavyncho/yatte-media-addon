import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sdk from 'stremio-addon-sdk';

const here = path.dirname(fileURLToPath(import.meta.url));
const { getRouter } = sdk;

export function createHttpApp({ addonInterface, yatte, maxConnectionTestsPerMinute = 12, requestsPerMinute = 300, trustProxy = false }) {
  const app = express();
  const connectionChecks = new Map();
  const requests = new Map();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('content-security-policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://www.themoviedb.org; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    next();
  });
  app.use((req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const recent = (requests.get(key) || []).filter((time) => now - time < 60_000);
    if (recent.length >= requestsPerMinute) {
      res.setHeader('access-control-allow-origin', '*');
      return res.status(429).json({ error: { code: 'RATE_LIMIT', message: 'Limite de requêtes atteinte.' } });
    }
    if (requests.size >= 1000 && !requests.has(key)) requests.delete(requests.keys().next().value);
    recent.push(now);
    requests.set(key, recent);
    next();
  });
  app.get('/', (_req, res) => res.redirect('/configure'));
  app.get('/configure', async (_req, res, next) => {
    try { res.type('html').send(await fs.readFile(path.join(here, 'config', 'configure.html'), 'utf8')); }
    catch (error) { next(error); }
  });
  app.get('/credits', async (_req, res, next) => {
    try { res.type('html').send(await fs.readFile(path.join(here, 'config', 'credits.html'), 'utf8')); }
    catch (error) { next(error); }
  });
  app.use('/config', express.static(path.join(here, 'config'), { fallthrough: false, maxAge: '1h' }));
  app.use(express.json({ limit: '2kb', strict: true }));
  app.post('/api/connection-test', async (req, res) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const recent = (connectionChecks.get(key) || []).filter((time) => now - time < 60_000);
    if (recent.length >= maxConnectionTestsPerMinute) return res.status(429).json({ ok: false, message: 'Trop de tests récents. Réessayez dans une minute.' });
    if (connectionChecks.size >= 1000 && !connectionChecks.has(key)) connectionChecks.delete(connectionChecks.keys().next().value);
    recent.push(now);
    connectionChecks.set(key, recent);
    try {
      const result = await yatte.health({ serverUrl: req.body?.serverUrl, serverToken: req.body?.serverToken });
      res.json({ ok: result.status === 'ok', message: result.status === 'ok' ? 'Connexion Yatte réussie.' : 'Le serveur Yatte n’a pas confirmé sa disponibilité.' });
    } catch (error) {
      res.status(400).json({ ok: false, message: error.message });
    }
  });
  app.use(getRouter(addonInterface));
  app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND' } }));
  app.use((error, _req, res, _next) => {
    const status = error.type === 'entity.too.large' ? 413 : 400;
    res.status(status).json({ error: { code: 'INVALID_REQUEST', message: status === 413 ? 'Requête trop volumineuse.' : 'Requête invalide.' } });
  });
  return app;
}
