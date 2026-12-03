import test from 'node:test';
import assert from 'node:assert/strict';
import { InternetArchiveClient } from '../src/providers/internet-archive-client.js';
import { TmdbClient } from '../src/metadata/tmdb-client.js';
import { createStreamHandler } from '../src/streams/stream-handler.js';
import { CinemetaClient } from '../src/providers/cinemeta-client.js';

const publicDomainMark = 'https://creativecommons.org/publicdomain/mark/1.0/';

test('TMDB resolves the A Trip to the Moon IMDb ID to its title for archive search', async () => {
  const requests = [];
  const client = new TmdbClient({ token: 'test-token', fetchImpl: async (url) => {
    requests.push(new URL(url));
    if (new URL(url).pathname.endsWith('/find/tt0000417')) {
      return Response.json({ movie_results: [{ id: 775 }] });
    }
    return Response.json({ id: 775, title: 'Le Voyage dans la Lune', release_date: '1902-09-01' });
  } });
  const item = await client.getMovieByImdbId('tt0000417');
  assert.equal(item.name, 'Le Voyage dans la Lune');
  assert.equal(item.releaseInfo, '1902');
  assert.ok(requests.some((url) => url.pathname.endsWith('/find/tt0000417')));
  assert.ok(requests.some((url) => url.pathname.endsWith('/movie/775')));
});

test('Cinemeta supplies an IMDb movie title when the TMDB key is absent', async () => {
  const client = new CinemetaClient({ fetchImpl: async (url) => {
    assert.equal(new URL(url).href, 'https://v3-cinemeta.strem.io/meta/movie/tt0000417.json');
    return Response.json({ meta: { id: 'tt0000417', type: 'movie', name: 'A Trip to the Moon', releaseInfo: '1902' } });
  } });
  assert.deepEqual(await client.getMovieByImdbId('tt0000417'), { name: 'A Trip to the Moon', releaseInfo: '1902' });
});

test('Internet Archive search accepts only declared public-domain films with torrent and video files', async () => {
  const calls = [];
  const fetchImpl = async (input) => {
    const url = new URL(input);
    calls.push(url);
    if (url.hostname === 'archive.org' && url.pathname === '/advancedsearch.php') {
      return Response.json({ response: { docs: [
        { identifier: 'pd-film-2008', title: 'Big Buck Bunny', year: '2008', licenseurl: publicDomainMark },
        { identifier: 'pd-trailer-2008', title: 'Big Buck Bunny official trailer', year: '2008', licenseurl: publicDomainMark },
        { identifier: 'pd-wrong-year', title: 'Big Buck Bunny 1998', year: '1998', licenseurl: publicDomainMark },
        { identifier: 'licensed-film-2008', title: 'Big Buck Bunny licensed', year: '2008', licenseurl: 'https://creativecommons.org/licenses/by/4.0/' },
      ] } });
    }
    const identifier = decodeURIComponent(url.pathname.split('/').at(-1));
    return Response.json({ metadata: { identifier, title: 'Big Buck Bunny', mediatype: 'movies', licenseurl: publicDomainMark }, files: [
      { name: 'big-buck-bunny_archive.torrent', format: 'Archive BitTorrent', size: '1000' },
      { name: 'Big Buck Bunny.mp4', format: 'MPEG4', size: '2000' },
    ] });
  };
  const client = new InternetArchiveClient({ fetchImpl });
  const results = await client.searchPublicDomainMovies('Big Buck Bunny', '2008');
  assert.equal(results.length, 1);
  assert.equal(results[0].identifier, 'pd-film-2008');
  assert.equal(results[0].videoFile, 'Big Buck Bunny.mp4');
  assert.ok(calls.some((url) => url.pathname === '/metadata/pd-film-2008'));
  assert.ok(!calls.some((url) => url.pathname.endsWith('pd-trailer-2008')));
  assert.ok(!calls.some((url) => url.pathname.endsWith('licensed-film-2008')));
});

test('Stremio stream requests for IMDb movie IDs return signed Yatte URLs for public-domain results', async () => {
  let lookedUpId;
  const handler = createStreamHandler({
    tmdb: { getMovieByImdbId: async (id) => { lookedUpId = id; return { name: 'Big Buck Bunny', releaseInfo: '2008' }; } },
    internetArchive: { searchPublicDomainMovies: async () => [{ identifier: 'pd-film-2008', title: 'Big Buck Bunny', year: '2008', videoFile: 'Big Buck Bunny.mp4', sizeBytes: 2048 }] },
    yatte: { publicDomainStreamUrl: async (_config, item) => `https://media.example/api/v1/addon/public-domain/${item.identifier}` },
  });
  const result = await handler({ type: 'movie', id: 'tt0000417', config: { serverUrl: 'https://media.example', serverToken: 'token' } });
  assert.equal(lookedUpId, 'tt0000417');
  assert.equal(result.streams.length, 1);
  assert.equal(result.streams[0].url, 'https://media.example/api/v1/addon/public-domain/pd-film-2008');
  assert.equal(result.streams[0].filename, 'Big Buck Bunny.mp4');
});

test('Stremio IMDb stream requests fall back to Cinemeta when TMDB cannot resolve the title', async () => {
  const handler = createStreamHandler({
    tmdb: { getMovieByImdbId: async () => { throw new Error('TMDB key missing'); } },
    cinemeta: { getMovieByImdbId: async () => ({ name: 'A Trip to the Moon', releaseInfo: '1902' }) },
    internetArchive: { searchPublicDomainMovies: async () => [{ identifier: 'pd-film-1902', title: 'A Trip to the Moon', year: '1902', videoFile: 'film.mp4', sizeBytes: 1 }] },
    yatte: { publicDomainStreamUrl: async (_config, item) => `https://media.example/${item.identifier}` },
  });
  const result = await handler({ type: 'movie', id: 'tt0000417', config: { serverUrl: 'https://media.example', serverToken: 'token' } });
  assert.equal(result.streams.length, 1);
  assert.equal(result.streams[0].url, 'https://media.example/pd-film-1902');
  assert.match(result.streams[0].description, /A Trip to the Moon \(1902\)/);
  assert.doesNotMatch(result.streams[0].description, /1902\) \(1902\)/);
});
