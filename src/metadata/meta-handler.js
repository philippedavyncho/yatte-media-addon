import { downloadProgressDescription } from '../utils/download-progress.js';

export function createMetaHandler({ tmdb, yatte }) {
  return async ({ type, id, config = {} }) => {
    if (typeof id !== 'string') return { meta: null };
    const tmdbMatch = /^tmdb:(movie|series):(\d{1,12})$/.exec(id);
    if (tmdbMatch && tmdbMatch[1] === type) {
      try { return { meta: await tmdb.getItem(type, tmdbMatch[2]) }; }
      catch { return { meta: null }; }
    }
    const libraryMatch = /^yatte:library:([a-f\d]{64})$/.exec(id);
    if (libraryMatch && config.serverUrl && config.serverToken) {
      try {
        const result = await yatte.item(config, libraryMatch[1]);
        return { meta: result?.meta || null };
      } catch { return { meta: null }; }
    }
    const downloadMatch = /^yatte:download:([a-f\d]{16})$/i.exec(id);
    if (downloadMatch && config.serverUrl && config.serverToken) {
      try {
        const item = (await yatte.download(config, downloadMatch[1]))?.item;
        if (!item || item.type !== type) return { meta: null };
        return { meta: {
          id,
          type: item.type,
          name: item.name,
          description: downloadProgressDescription(item),
        } };
      } catch { return { meta: null }; }
    }
    return { meta: null };
  };
}
