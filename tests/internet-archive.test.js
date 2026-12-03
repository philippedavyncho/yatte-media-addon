import test from 'node:test';
import assert from 'node:assert/strict';
import { InternetArchiveClient } from '../src/providers/internet-archive-client.js';
import { TmdbClient } from '../src/metadata/tmdb-client.js';
import { createStreamHandler } from '../src/streams/stream-handler.js';

const publicDomainMark = 'https://creativecommons.org/publicdomain/mark/1.0/';

test('TMDB resolves a Stremio IMDb movie ID to the localized title used for archive search', async () => {
  const requests = [];
  const client = new TmdbClient({ token: 'test-token', fetchImpl: async (url) => {
    requests.push(new URL(url));
    if (new URL(url).pathname.endsWith('/find/tt1254207')) {
      return Response.json({ movie_results: [{ id: 775 }] });
    }
    return Response.json({ id: 775, title: 'Le Voyage dans la Lune', release_date: '1902-09-01' });
  } });
  const item = await client.getMovieByImdbId('tt1254207');
  assert.equal(item.name, 'Le Voyage dans la Lune');
  assert.equal(item.releaseInfo, '1902');
  assert.ok(requests.some((url) => url.pathname.endsWith('/find/tt1254207')));
  assert.ok(requests.some((url) => url.pathname.endsWith('/movie/775')));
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
  const result = await handler({ type: 'movie', id: 'tt1254207', config: { serverUrl: 'https://media.example', serverToken: 'token' } });
  assert.equal(lookedUpId, 'tt1254207');
  assert.equal(result.streams.length, 1);
  assert.equal(result.streams[0].url, 'https://media.example/api/v1/addon/public-domain/pd-film-2008');
  assert.equal(result.streams[0].filename, 'Big Buck Bunny.mp4');
});
