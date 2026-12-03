import { MemoryCache } from '../utils/cache.js';

const CINEMETA_ROOT = 'https://v3-cinemeta.strem.io/meta/movie/';

export class CinemetaClient {
  constructor({ fetchImpl = fetch, cache = new MemoryCache({ ttlMs: 5 * 60_000, maxEntries: 250 }) } = {}) {
    this.fetchImpl = fetchImpl;
    this.cache = cache;
  }

  async getMovieByImdbId(id) {
    if (!/^tt\d{5,10}$/.test(String(id))) return null;
    const key = `cinemeta:${id}`;
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await this.fetchImpl(new URL(`${id}.json`, CINEMETA_ROOT), {
        headers: { accept: 'application/json' }, signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Cinemeta a répondu ${response.status}`);
      const data = await response.json();
      const meta = data?.meta;
      if (meta?.id !== id || meta.type !== 'movie' || typeof meta.name !== 'string' || !meta.name.trim()) return null;
      const item = { name: meta.name.trim(), releaseInfo: /^\d{4}/.test(meta.releaseInfo || '') ? meta.releaseInfo.slice(0, 4) : undefined };
      this.cache.set(key, item);
      return item;
    } finally { clearTimeout(timer); }
  }
}
