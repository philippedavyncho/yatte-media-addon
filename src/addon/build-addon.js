import sdk from 'stremio-addon-sdk';
import { manifest } from './manifest.js';
import { createCatalogHandler } from '../catalogs/catalogs.js';
import { createMetaHandler } from '../metadata/meta-handler.js';
import { createStreamHandler } from '../streams/stream-handler.js';

const { addonBuilder } = sdk;

export function buildAddon({ tmdb, cinemeta, yatte, internetArchive }) {
  const builder = new addonBuilder(manifest);
  builder.defineCatalogHandler(createCatalogHandler({ tmdb, yatte }));
  builder.defineMetaHandler(createMetaHandler({ tmdb, yatte }));
  builder.defineStreamHandler(createStreamHandler({ yatte, tmdb, cinemeta, internetArchive }));
  return builder.getInterface();
}
