import { catalogManifest } from '../catalogs/catalogs.js';

export const manifest = {
  id: 'community.yatte.media',
  version: '1.0.0',
  name: 'Yatte Media',
  description: 'Catalogues de films et séries avec bibliothèque personnelle Yatte facultative.',
  types: ['movie', 'series'],
  catalogs: catalogManifest,
  resources: ['catalog', 'meta', 'stream'],
  idPrefixes: ['tmdb:', 'yatte:'],
  config: [
    { key: 'serverUrl', type: 'text', title: 'Adresse HTTPS du serveur Yatte', required: false },
    { key: 'serverToken', type: 'password', title: 'Jeton Yatte en lecture seule', required: false },
  ],
  behaviorHints: { configurable: true, configurationRequired: false, p2p: false },
};
