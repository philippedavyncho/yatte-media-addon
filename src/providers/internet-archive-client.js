import { MemoryCache } from '../utils/cache.js';

const SEARCH_ROOT = 'https://archive.org/advancedsearch.php';
const METADATA_ROOT = 'https://archive.org/metadata/';
const PUBLIC_DOMAIN_LICENSES = new Set([
  'https://creativecommons.org/publicdomain/mark/1.0/',
  'http://creativecommons.org/publicdomain/mark/1.0/',
  'https://creativecommons.org/publicdomain/zero/1.0/',
  'http://creativecommons.org/publicdomain/zero/1.0/',
]);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.m4v', '.mkv', '.webm', '.mov', '.avi', '.ogv', '.ts', '.m2ts']);

function normalize(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').replace(/[^a-z\d]+/g, ' ').trim();
}

function escapePhrase(value) {
  return value.replace(/[+\-!(){}\[\]^"~*?:\\/]/g, '\\$&');
}

async function requestJson(fetchImpl, url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) throw new Error(`Internet Archive a répondu ${response.status}`);
    return await response.json();
  } finally { clearTimeout(timer); }
}

export class InternetArchiveClient {
  constructor({ fetchImpl = fetch, cache = new MemoryCache({ ttlMs: 5 * 60_000, maxEntries: 100 }) } = {}) {
    this.fetchImpl = fetchImpl;
    this.cache = cache;
  }

  async searchPublicDomainMovies(title, year) {
    if (typeof title !== 'string' || !title.trim()) return [];
    const cleanTitle = title.trim().slice(0, 120);
    const query = `mediatype:movies AND (licenseurl:"https://creativecommons.org/publicdomain/mark/1.0/" OR licenseurl:"http://creativecommons.org/publicdomain/mark/1.0/" OR licenseurl:"https://creativecommons.org/publicdomain/zero/1.0/" OR licenseurl:"http://creativecommons.org/publicdomain/zero/1.0/") AND title:"${escapePhrase(cleanTitle)}"`;
    const params = new URLSearchParams({ q: query, output: 'json', rows: '12', page: '1' });
    params.append('fl[]', 'identifier');
    params.append('fl[]', 'title');
    params.append('fl[]', 'year');
    params.append('fl[]', 'licenseurl');
    const searchUrl = `${SEARCH_ROOT}?${params}`;
    const searchKey = `ia-search:${normalize(cleanTitle)}:${year || ''}`;
    const cached = this.cache.get(searchKey);
    if (cached !== undefined) return cached;

    const search = await requestJson(this.fetchImpl, searchUrl);
    const docs = search?.response?.docs;
    if (!Array.isArray(docs)) throw new Error('Réponse de recherche Internet Archive invalide.');
    const matching = docs
      .filter((doc) => typeof doc.identifier === 'string' && /^[\w-]{5,80}$/.test(doc.identifier)
        && typeof doc.title === 'string' && !/\b(trailer|teaser|preview|clip|sample|excerpt)\b/i.test(doc.title)
        && PUBLIC_DOMAIN_LICENSES.has(String(doc.licenseurl).toLowerCase()))
      .sort((left, right) => {
        const yearMatch = Number(String(right.year || '').slice(0, 4) === String(year || '')) - Number(String(left.year || '').slice(0, 4) === String(year || ''));
        const exactMatch = Number(normalize(right.title) === normalize(cleanTitle)) - Number(normalize(left.title) === normalize(cleanTitle));
        return yearMatch || exactMatch;
      })
      .slice(0, 8);

    const results = (await Promise.all(matching.map(async (doc) => {
      const metadata = await requestJson(this.fetchImpl, new URL(encodeURIComponent(doc.identifier), METADATA_ROOT));
      const record = metadata?.metadata;
      if (record?.identifier !== doc.identifier || record?.mediatype !== 'movies'
        || /\b(trailer|teaser|preview|clip|sample|excerpt)\b/i.test(String(record.title || ''))
        || !PUBLIC_DOMAIN_LICENSES.has(String(record.licenseurl || '').toLowerCase())) return null;
      const recordYear = String(record.year || doc.year || /\b(18\d{2}|19\d{2}|20\d{2})\b/.exec(String(record.title || ''))?.[1] || '').slice(0, 4);
      if (year && recordYear && recordYear !== String(year).slice(0, 4)) return null;
      const files = Array.isArray(metadata.files) ? metadata.files : [];
      const torrent = files.find((file) => typeof file.name === 'string' && file.name.toLowerCase().endsWith('.torrent'));
      const videoFiles = files.filter((file) => typeof file.name === 'string'
        && VIDEO_EXTENSIONS.has(file.name.slice(file.name.lastIndexOf('.')).toLowerCase()));
      if (!torrent || videoFiles.length === 0) return null;
      const wanted = normalize(cleanTitle);
      const ranked = videoFiles.map((file) => ({ file, score: Number(normalize(file.name).includes(wanted)) }))
        .sort((left, right) => right.score - left.score || Number(right.file.name.toLowerCase().endsWith('.mp4')) - Number(left.file.name.toLowerCase().endsWith('.mp4')));
      const selected = ranked[0].file;
      return {
        identifier: doc.identifier,
        title: record.title,
        year: recordYear,
        licenseUrl: String(record.licenseurl),
        detailsUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
        torrentFile: torrent.name,
        videoFile: selected.name,
        sizeBytes: Number(selected.size || 0),
      };
    }))).filter(Boolean);
    this.cache.set(searchKey, results);
    return results;
  }
}
