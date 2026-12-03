import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryCache } from '../src/utils/cache.js';
import { mapTmdbMeta, TmdbClient } from '../src/metadata/tmdb-client.js';
import { createCatalogHandler } from '../src/catalogs/catalogs.js';
import { createMetaHandler } from '../src/metadata/meta-handler.js';
import { createStreamHandler } from '../src/streams/stream-handler.js';
import { validateServerUrl } from '../src/providers/yatte-server-client.js';
import { manifest } from '../src/addon/manifest.js';
import sdk from 'stremio-addon-sdk';
import express from 'express';
import { buildAddon } from '../src/addon/build-addon.js';
import { createHttpApp } from '../src/server-app.js';

test('manifest advertises the requested independent movie and series resources', () => {
  assert.equal(manifest.id, 'community.yatte.media');
  assert.deepEqual(manifest.types, ['movie', 'series']);
  assert.deepEqual(manifest.resources, ['catalog', 'meta', 'stream']);
  assert.ok(manifest.catalogs.some((catalog) => catalog.id === 'popular_movies'));
  assert.ok(manifest.catalogs.some((catalog) => catalog.id === 'series_genre_10765'));
  assert.equal(manifest.behaviorHints.configurationRequired, false);
});

test('official SDK builder and protocol router serve manifest and catalog JSON', async () => {
  const addon = buildAddon({
    tmdb: {
      request: async () => ({ results: [{ id: 7, title: 'Big Buck Bunny', release_date: '2008-01-01', poster_path: '/bunny.jpg' }] }),
      getItem: async () => null,
      image: (path) => path ? `https://image.tmdb.org/t/p/w500${path}` : undefined,
    },
    yatte: { library: async () => ({ items: [] }), downloads: async () => ({ items: [] }), item: async () => null },
  });
  const app = express();
  app.use(sdk.getRouter(addon));
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const manifestResponse = await fetch(`${base}/manifest.json`);
    assert.equal(manifestResponse.status, 200);
    assert.equal((await manifestResponse.json()).id, 'community.yatte.media');
    const catalogResponse = await fetch(`${base}/catalog/movie/popular_movies.json`);
    assert.equal(catalogResponse.status, 200);
    const { metas } = await catalogResponse.json();
    assert.equal(metas[0].id, 'tmdb:movie:7');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('configuration page tests a Yatte server and generates a configured Stremio manifest link', async () => {
  const addon = buildAddon({ tmdb: { request: async () => ({ results: [] }), getItem: async () => null, image: () => undefined }, yatte: { library: async () => ({ items: [] }), downloads: async () => ({ items: [] }), item: async () => null } });
  const app = createHttpApp({
    addonInterface: addon,
    maxConnectionTestsPerMinute: 1,
    yatte: { health: async (config) => config.serverToken === 'read-only' ? { status: 'ok' } : Promise.reject(new Error('Jeton invalide.')) },
  });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const page = await fetch(`${base}/configure`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Tester la connexion/);
    const script = await fetch(`${base}/config/configure.js`);
    assert.equal(script.status, 200);
    const configValue = encodeURIComponent(JSON.stringify({ serverUrl: 'https://media.example', serverToken: 'read-only' }));
    const connection = await fetch(`${base}/api/connection-test`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ serverUrl: 'https://media.example', serverToken: 'read-only' }),
    });
    assert.equal((await connection.json()).ok, true);
    const configuredManifest = await fetch(`${base}/${configValue}/manifest.json`);
    const configuredJson = await configuredManifest.json();
    assert.equal(configuredJson.id, 'community.yatte.media');
    assert.equal(configuredJson.behaviorHints.configurable, undefined);
    const rateLimited = await fetch(`${base}/api/connection-test`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ serverUrl: 'https://media.example', serverToken: 'read-only' }),
    });
    assert.equal(rateLimited.status, 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('HTTP request limiter bounds access and keeps the addon response CORS-readable', async () => {
  const addon = buildAddon({ tmdb: { request: async () => ({ results: [] }), getItem: async () => null, image: () => undefined }, yatte: { library: async () => ({ items: [] }), downloads: async () => ({ items: [] }), item: async () => null } });
  const app = createHttpApp({ addonInterface: addon, yatte: { health: async () => ({ status: 'ok' }) }, requestsPerMinute: 1 });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/manifest.json`;
    assert.equal((await fetch(url)).status, 200);
    const limited = await fetch(url);
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('access-control-allow-origin'), '*');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('TMDB metadata maps to stable Stremio movie and series IDs with French fields', async () => {
  const requests = [];
  const tmdb = new TmdbClient({ token: 'test-token', language: 'fr-FR', cache: new MemoryCache(), fetchImpl: async (url, options) => {
    requests.push([new URL(url), options]);
    return Response.json({ id: 42, title: 'Film légal', release_date: '2024-05-01', overview: 'Description', poster_path: '/poster.jpg', genres: [{ name: 'Drame' }] });
  } });
  const item = await tmdb.request('movie/popular', { page: 1 });
  const mapped = mapTmdbMeta(item, 'movie', tmdb);
  assert.equal(mapped.id, 'tmdb:movie:42');
  assert.equal(mapped.name, 'Film légal');
  assert.equal(mapped.releaseInfo, '2024');
  assert.equal(mapped.poster, 'https://image.tmdb.org/t/p/w500/poster.jpg');
  assert.equal(requests[0][0].searchParams.get('language'), 'fr-FR');
  assert.equal(requests[0][1].headers.authorization, 'Bearer test-token');
});

test('TMDB cache avoids duplicate provider requests', async () => {
  let calls = 0;
  const tmdb = new TmdbClient({ token: 'test', fetchImpl: async () => { calls++; return Response.json({ results: [] }); } });
  await tmdb.request('movie/popular');
  await tmdb.request('movie/popular');
  assert.equal(calls, 1);
});

test('catalog search uses the proper TMDB endpoint and personal catalog survives server failure', async () => {
  const requested = [];
  const handler = createCatalogHandler({
    tmdb: { request: async (endpoint, params) => { requested.push([endpoint, params]); return { results: [{ id: 3, title: 'Test', release_date: '2020-01-01' }] }; }, image: () => undefined },
    yatte: { library: async () => { throw new Error('offline'); }, downloads: async () => { throw new Error('offline'); } },
  });
  const searched = await handler({ type: 'movie', id: 'popular_movies', extra: { search: 'exemple' } });
  assert.equal(requested[0][0], 'search/movie');
  assert.equal(requested[0][1].query, 'exemple');
  assert.equal(searched.metas[0].id, 'tmdb:movie:3');
  assert.deepEqual(await handler({ type: 'movie', id: 'my_library_movies', config: { serverUrl: 'https://media.example', serverToken: 'token' } }), { metas: [] });
});

test('meta and stream resources return empty results without a connected personal library', async () => {
  const meta = createMetaHandler({ tmdb: { getItem: async () => ({ id: 'tmdb:movie:3', type: 'movie' }) }, yatte: { item: async () => null } });
  const streams = createStreamHandler({ yatte: { item: async () => null } });
  assert.equal((await meta({ type: 'movie', id: 'unknown' })).meta, null);
  assert.deepEqual(await streams({ type: 'movie', id: 'tmdb:movie:3' }), { streams: [] });
});

test('download catalog entries show the live torrent status from the configured Yatte server', async () => {
  const requested = [];
  const meta = createMetaHandler({
    tmdb: {},
    yatte: { download: async (_config, id) => { requested.push(id); return { item: { id, type: 'movie', name: 'Film public', status: 'active', progress: 42.5, downloadSpeedBytesPerSecond: 1024, etaSeconds: 65 } }; } },
  });
  const result = await meta({
    type: 'movie', id: 'yatte:download:0123456789abcdef',
    config: { serverUrl: 'https://media.example', serverToken: 'read-only' },
  });
  assert.deepEqual(requested, ['0123456789abcdef']);
  assert.equal(result.meta.name, 'Film public');
  assert.match(result.meta.description, /43 %/);
  assert.match(result.meta.description, /1\.0 Kio\/s/);
  assert.match(result.meta.description, /reste 1 min/);
});

test('public server URL validation blocks local hosts and credentials', async () => {
  await assert.rejects(validateServerUrl('http://127.0.0.1:8787', { publicMode: true, allowPrivate: true }), /HTTPS/);
  await assert.rejects(validateServerUrl('https://user:pass@example.com', { publicMode: true }), /sans identifiants/);
  await assert.rejects(validateServerUrl('https://localhost', { publicMode: true }), /privées ou locales/);
});
