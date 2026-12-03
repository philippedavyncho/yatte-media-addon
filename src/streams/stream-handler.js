export function createStreamHandler({ yatte }) {
  return async ({ type, id, config = {} }) => {
    if (!config.serverUrl || !config.serverToken || typeof id !== 'string') return { streams: [] };
    const match = /^yatte:(?:library|video):([a-f\d]{64})$/.exec(id);
    if (!match) return { streams: [] };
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
    } catch {
      return { streams: [] };
    }
  };
}
