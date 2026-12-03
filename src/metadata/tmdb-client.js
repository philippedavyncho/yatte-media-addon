import { MemoryCache } from '../utils/cache.js';

const API_ROOT = 'https://api.themoviedb.org/3/';
const IMAGE_ROOT = 'https://image.tmdb.org/t/p/';

export class TmdbError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'TmdbError';
    this.status = status;
  }
}

export class TmdbClient {
  constructor({ token, language = 'fr-FR', fetchImpl = fetch, cache = new MemoryCache() }) {
    this.token = token;
    this.language = language;
    this.fetchImpl = fetchImpl;
    this.cache = cache;
  }

  async request(endpoint, params = {}) {
    if (!this.token) throw new TmdbError('Le catalogue TMDB est indisponible : configurez TMDB_API_READ_ACCESS_TOKEN.', 503);
    if (!/^(?:(?:movie|tv)\/\d{1,12}|(?:movie|tv)\/(?:popular|now_playing|on_the_air)|discover\/(?:movie|tv)|search\/(?:movie|tv)|genre\/(?:movie|tv)\/list|find\/tt\d{5,10})$/.test(endpoint)) {
      throw new TmdbError('Requête TMDB non autorisée', 400);
    }
    const query = new URLSearchParams({ language: this.language, ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) });
    const url = new URL(endpoint, API_ROOT);
    url.search = query.toString();
    const key = url.href;
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await this.fetchImpl(url, {
        headers: { authorization: `Bearer ${this.token}`, accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) throw new TmdbError(`TMDB a répondu ${response.status}`, response.status >= 400 && response.status < 500 ? 502 : 503);
      const data = await response.json();
      this.cache.set(key, data);
      return data;
    } catch (error) {
      if (error instanceof TmdbError) throw error;
      if (error.name === 'AbortError') throw new TmdbError('Délai dépassé en interrogeant TMDB.', 504);
      throw new TmdbError('TMDB est momentanément inaccessible.', 503);
    } finally {
      clearTimeout(timer);
    }
  }

  image(path, size = 'w500') {
    return typeof path === 'string' && path.startsWith('/') ? new URL(`${size}${path}`, IMAGE_ROOT).href : undefined;
  }

  async getItem(type, id) {
    if (!['movie', 'series'].includes(type) || !/^\d{1,12}$/.test(String(id))) return null;
    const kind = type === 'series' ? 'tv' : 'movie';
    const item = await this.request(`${kind}/${id}`, { append_to_response: 'external_ids' });
    return mapTmdbMeta(item, type, this);
  }

  async getMovieByImdbId(id) {
    if (!/^tt\d{5,10}$/.test(String(id))) return null;
    const result = await this.request(`find/${id}`, { external_source: 'imdb_id' });
    const movie = result.movie_results?.[0];
    return movie ? this.getItem('movie', String(movie.id)) : null;
  }
}

export function mapTmdbMeta(item, type, client) {
  const releaseDate = type === 'series' ? item.first_air_date : item.release_date;
  const title = type === 'series' ? item.name : item.title;
  if (!title || !Number.isInteger(Number(item.id))) return null;
  return {
    id: `tmdb:${type}:${item.id}`,
    type,
    name: title,
    poster: client.image(item.poster_path),
    background: client.image(item.backdrop_path, 'w1280'),
    description: item.overview || undefined,
    releaseInfo: typeof releaseDate === 'string' ? releaseDate.slice(0, 4) : undefined,
    genres: Array.isArray(item.genres) ? item.genres.map((genre) => genre.name) : undefined,
  };
}
