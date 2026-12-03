import { buildAddon } from './addon/build-addon.js';
import { validateEnv, env } from './config/env.js';
import { TmdbClient } from './metadata/tmdb-client.js';
import { YatteServerClient } from './providers/yatte-server-client.js';
import { InternetArchiveClient } from './providers/internet-archive-client.js';
import { CinemetaClient } from './providers/cinemeta-client.js';
import { createHttpApp } from './server-app.js';

validateEnv();
const yatte = new YatteServerClient({ publicMode: env.publicMode, allowPrivate: env.allowPrivateServer, timeoutMs: env.serverTimeoutMs });
const addonInterface = buildAddon({
  tmdb: new TmdbClient({ token: env.tmdbToken, language: env.tmdbLanguage }),
  cinemeta: new CinemetaClient(),
  yatte,
  internetArchive: new InternetArchiveClient(),
});
const app = createHttpApp({ addonInterface, yatte, requestsPerMinute: env.requestsPerMinute, trustProxy: env.trustProxy });
const server = app.listen(env.port, env.host, () => console.log(JSON.stringify({ level: 'info', name: 'Yatte Media', host: env.host, port: env.port, https: 'terminate TLS at the hosting proxy' })));
