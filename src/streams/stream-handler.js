export function createStreamHandler({ yatte, tmdb, cinemeta, internetArchive }) {
  return async ({ type, id, config = {} }) => {
    if (typeof id !== 'string') return { streams: [] };
    const match = /^yatte:(?:library|video):([a-f\d]{64})$/.exec(id);
    if (match) {
      if (!config.serverUrl || !config.serverToken) return { streams: [] };
      try {
        const result = await yatte.item(config, match[1]);
        const item = result?.item;
        if (!item || !item.completed || !['movie', 'series'].includes(type) || item.type !== type || typeof item.streamUrl !== 'string') return { streams: [] };
        const streamUrl = new URL(item.streamUrl);
        if (!['http:', 'https:'].includes(streamUrl.protocol) || streamUrl.username || streamUrl.password) return { streams: [] };
        return {
          streams: [{
            name: 'Yatte Media',
            description: item.name,
            url: streamUrl.href,
            filename: item.filename,
            behaviorHints: { notWebReady: true },
          }],
        };
      } catch { return { streams: [] }; }
    }

    if (type !== 'movie' || !config.serverUrl || !config.serverToken || !tmdb || !internetArchive) return { streams: [] };
    try {
      let item;
      const tmdbMatch = /^tmdb:movie:(\d{1,12})$/.exec(id);
      if (tmdbMatch) item = await tmdb.getItem('movie', tmdbMatch[1]);
      else if (/^tt\d{5,10}$/.test(id)) {
        try { item = await tmdb?.getMovieByImdbId(id); } catch { /* Try Stremio's metadata source below. */ }
        if (!item?.name) item = await cinemeta?.getMovieByImdbId(id);
      }
      if (!item?.name) return { streams: [] };

      const candidates = await internetArchive.searchPublicDomainMovies(item.name, item.releaseInfo);
      const streams = [];
      for (const candidate of candidates) {
        const url = await yatte.publicDomainStreamUrl(config, candidate);
        const size = candidate.sizeBytes > 0 ? `${(candidate.sizeBytes / 1024 ** 2).toFixed(0)} Mio` : 'taille inconnue';
        const year = /^\d{4}$/.test(candidate.year || '') ? candidate.year : '';
        const title = year && !new RegExp(`\\b${year}\\b`).test(candidate.title) ? `${candidate.title} (${year})` : candidate.title;
        streams.push({
          name: 'Internet Archive · torrent domaine public',
          description: `${title} · licence déclarée domaine public · ${size}`,
          url,
          filename: candidate.videoFile.split(/[\\/]/).at(-1),
          behaviorHints: { notWebReady: true },
        });
      }
      return { streams };
    } catch {
      return { streams: [] };
    }
  };
}
