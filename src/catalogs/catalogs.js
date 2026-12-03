import { mapTmdbMeta } from '../metadata/tmdb-client.js';

const CATALOGS = [
  { id: 'popular_movies', type: 'movie', name: 'Films populaires', endpoint: 'movie/popular' },
  { id: 'new_movies', type: 'movie', name: 'Nouveautés cinéma', endpoint: 'movie/now_playing' },
  { id: 'popular_series', type: 'series', name: 'Séries populaires', endpoint: 'tv/popular' },
  { id: 'new_series', type: 'series', name: 'Nouveautés séries', endpoint: 'tv/on_the_air' },
  { id: 'my_library_movies', type: 'movie', name: 'Ma bibliothèque Yatte · Films', personal: true },
  { id: 'my_library_series', type: 'series', name: 'Ma bibliothèque Yatte · Séries', personal: true },
  { id: 'my_downloads_movies', type: 'movie', name: 'Téléchargements Yatte · Films', downloads: true },
  { id: 'my_downloads_series', type: 'series', name: 'Téléchargements Yatte · Séries', downloads: true },
];

const GENRES = {
  movie: [
    [28, 'Action'], [12, 'Aventure'], [16, 'Animation'], [35, 'Comédie'], [80, 'Policier'],
    [99, 'Documentaire'], [18, 'Drame'], [10751, 'Famille'], [14, 'Fantastique'], [36, 'Histoire'],
    [27, 'Horreur'], [10402, 'Musique'], [9648, 'Mystère'], [10749, 'Romance'], [878, 'Science-fiction'],
    [10770, 'Téléfilm'], [53, 'Thriller'], [10752, 'Guerre'], [37, 'Western'],
  ],
  series: [
    [10759, 'Action et aventure'], [16, 'Animation'], [35, 'Comédie'], [80, 'Policier'],
    [99, 'Documentaire'], [18, 'Drame'], [10751, 'Famille'], [10762, 'Jeunesse'], [9648, 'Mystère'],
    [10763, 'Actualités'], [10764, 'Télé-réalité'], [10765, 'Science-fiction et fantastique'],
    [10766, 'Feuilleton'], [10767, 'Talk-show'], [10768, 'Guerre et politique'], [37, 'Western'],
  ],
};

const GENRE_CATALOGS = Object.entries(GENRES).flatMap(([type, genres]) => genres.map(([genreId, genreName]) => ({
  id: `${type}_genre_${genreId}`,
  type,
  name: `${type === 'movie' ? 'Films' : 'Séries'} · ${genreName}`,
  genreId,
})));

export const catalogDefinitions = [...CATALOGS, ...GENRE_CATALOGS];
export const catalogManifest = catalogDefinitions.map(({ id, type, name }) => ({ type, id, name, extra: [{ name: 'search', isRequired: false }] }));

export function createCatalogHandler({ tmdb, yatte }) {
  return async ({ type, id, extra = {}, config = {} }) => {
    const definition = catalogDefinitions.find((catalog) => catalog.id === id && catalog.type === type);
    if (!definition) return { metas: [] };
    const skip = Number.parseInt(extra.skip || '0', 10);
    const page = Number.isFinite(skip) && skip >= 0 ? Math.min(500, Math.floor(skip / 100) + 1) : 1;
    const params = { page };
    const search = typeof extra.search === 'string' ? extra.search.trim().slice(0, 100) : '';

    if (definition.personal || definition.downloads) {
      const key = config.serverUrl && config.serverToken;
      if (!key) return { metas: [] };
      try {
        if (definition.personal) {
          const data = await yatte.library(config, { type, search });
          return { metas: (data.items || []).filter((item) => item.type === type && typeof item.name === 'string').map(yatteMeta) };
        }
        const data = await yatte.downloads(config);
        return { metas: (data.items || []).filter((item) => item.type === type && typeof item.name === 'string' && (!search || item.name.toLowerCase().includes(search.toLowerCase()))).map(yatteDownloadMeta) };
      } catch {
        return { metas: [] };
      }
    }

    let endpoint = definition.endpoint;
    if (search) {
      endpoint = `search/${type === 'series' ? 'tv' : 'movie'}`;
      params.query = search;
    } else if (definition.genreId) {
      endpoint = `discover/${type === 'series' ? 'tv' : 'movie'}`;
      params.with_genres = definition.genreId;
      params.sort_by = 'popularity.desc';
    }

    const data = await tmdb.request(endpoint, params);
    return { metas: (data.results || []).map((item) => mapTmdbMeta(item, type, tmdb)).filter(Boolean) };
  };
}

function yatteMeta(item) {
  return {
    id: `yatte:library:${item.id}`,
    type: item.type,
    name: item.name,
    poster: item.poster || undefined,
    description: item.description || `${item.sizeBytes ? `${formatBytes(item.sizeBytes)} · ` : ''}Disponible sur votre serveur Yatte`,
    releaseInfo: item.releaseInfo || undefined,
  };
}

function yatteDownloadMeta(item) {
  const progress = Math.min(100, Math.max(0, Number(item.progress || 0)));
  return {
    id: `yatte:download:${item.id}`,
    type: item.type,
    name: item.name,
    poster: item.poster || undefined,
    description: `Téléchargement ${progress.toFixed(0)} % · ${item.status}`,
  };
}

function formatBytes(value) {
  if (!value) return '';
  const units = ['o', 'Kio', 'Mio', 'Gio', 'Tio'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++; }
  return `${size.toFixed(unit ? 1 : 0)} ${units[unit]}`;
}
