import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const MAX_RESPONSE_BYTES = 1024 * 1024;

function isPrivateAddress(address) {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 0 || b === 168)) || (a === 198 && (b === 18 || b === 19 || b === 51))
      || (a === 203 && b === 0);
  }
  if (net.isIPv6(address)) {
    const lower = address.toLowerCase();
    return lower === '::' || lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd')
      || /^fe[89ab]/.test(lower) || lower.startsWith('2001:db8:') || lower.startsWith('::ffff:');
  }
  return true;
}

export async function validateServerUrl(input, { publicMode = true, allowPrivate = false } = {}) {
  let url;
  try { url = new URL(input); } catch { throw new Error('Adresse du serveur Yatte invalide.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Utilisez une URL HTTP(S) sans identifiants, paramètres ni fragment.');
  }
  if (publicMode && url.protocol !== 'https:') throw new Error('Un addon hébergé publiquement exige une URL HTTPS pour le serveur Yatte.');
  if (url.protocol === 'http:' && !(allowPrivate && !publicMode)) throw new Error('HTTP est réservé au mode auto-hébergé avec ALLOW_PRIVATE_SERVER_URL=true.');
  const literal = net.isIP(url.hostname);
  const addresses = literal ? [{ address: url.hostname }] : await dns.lookup(url.hostname, { all: true, verbatim: true }).catch(() => []);
  if (addresses.length === 0) throw new Error('Le nom de domaine du serveur Yatte ne se résout pas.');
  if ((publicMode || !allowPrivate) && addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new Error('Les adresses privées ou locales sont bloquées par le contrôle anti-SSRF.');
  }
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/`;
  return { url, address: addresses[0].address, family: net.isIP(addresses[0].address) };
}

function requestJson({ url, address, family }, endpoint, token, timeoutMs) {
  const target = new URL(endpoint, url);
  const transport = target.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = transport.request(target, {
      method: 'GET',
      headers: { accept: 'application/json', authorization: `Bearer ${token}` },
      lookup: (_hostname, _options, callback) => callback(null, address, family),
      timeout: timeoutMs,
    }, (response) => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(response.statusCode >= 300 && response.statusCode < 400 ? 'Redirection du serveur Yatte refusée.' : `Serveur Yatte indisponible (${response.statusCode}).`));
        return;
      }
      const chunks = [];
      let bytes = 0;
      response.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > MAX_RESPONSE_BYTES) request.destroy(new Error('Réponse du serveur Yatte trop volumineuse.'));
        else chunks.push(chunk);
      });
      response.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch { reject(new Error('Réponse JSON invalide du serveur Yatte.')); }
      });
    });
    request.on('timeout', () => request.destroy(new Error('Délai dépassé pour le serveur Yatte.')));
    request.on('error', reject);
    request.end();
  });
}

export class YatteServerClient {
  constructor({ publicMode = true, allowPrivate = false, timeoutMs = 4000 } = {}) {
    this.publicMode = publicMode;
    this.allowPrivate = allowPrivate;
    this.timeoutMs = timeoutMs;
  }

  async get(config, endpoint) {
    if (!config || typeof config.serverUrl !== 'string' || config.serverUrl.length > 2048
      || typeof config.serverToken !== 'string' || !config.serverToken || config.serverToken.length > 512) {
      throw new Error('Configurez une URL de serveur Yatte et un jeton de lecture seule.');
    }
    const parsed = await validateServerUrl(config.serverUrl, { publicMode: this.publicMode, allowPrivate: this.allowPrivate });
    return requestJson(parsed, endpoint, config.serverToken, this.timeoutMs);
  }

  health(config) { return this.get(config, 'api/v1/addon/health'); }
  async publicDomainStreamUrl(config, { identifier, videoFile }) {
    if (!config || typeof config.serverToken !== 'string' || !config.serverToken
      || !/^[\w-]{5,80}$/.test(identifier || '') || typeof videoFile !== 'string' || !videoFile) {
      throw new Error('Configuration Yatte ou résultat Internet Archive invalide.');
    }
    const parsed = await validateServerUrl(config.serverUrl, { publicMode: this.publicMode, allowPrivate: this.allowPrivate });
    const expires = String(Math.floor(Date.now() / 1000) + 6 * 60 * 60);
    const signature = crypto.createHmac('sha256', config.serverToken)
      .update(`${identifier}.${videoFile}.${expires}`).digest('base64url');
    const url = new URL(`/api/v1/addon/public-domain/${encodeURIComponent(identifier)}`, parsed.url);
    url.searchParams.set('file', videoFile);
    url.searchParams.set('expires', expires);
    url.searchParams.set('signature', signature);
    return url.href;
  }
  library(config, { type, search } = {}) {
    const query = new URLSearchParams();
    if (type) query.set('type', type);
    if (search) query.set('search', search.slice(0, 100));
    return this.get(config, `api/v1/addon/library${query.size ? `?${query}` : ''}`);
  }
  downloads(config) { return this.get(config, 'api/v1/addon/downloads'); }
  download(config, id) {
    if (!/^[a-f\d]{16}$/i.test(id || '')) return Promise.resolve(null);
    return this.get(config, `api/v1/addon/downloads/${id}`);
  }
  item(config, id) {
    if (!/^[a-f\d]{64}$/.test(id)) return Promise.resolve(null);
    return this.get(config, `api/v1/addon/library/${id}`);
  }
}
