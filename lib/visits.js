// Estimate unique visitors without cookies or raw addresses in Redis.
const crypto = require('node:crypto');
const { isIP, SocketAddress } = require('node:net');

// One fresh set for the reset. Never seed it from the old counter, expire
// its members, or clear it when a new version of the site is deployed.
const VISITORS = 'visitor:unique:v2';
const REQUEST_TIMEOUT_MS = 5000;

function config() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

function hasStore() {
  return config() !== null;
}

// SADD is idempotent. The number on the badge is always the set size, so
// concurrent page loads and retries cannot inflate a separate counter.
async function countVisitors(id) {
  const settings = config();
  if (!settings) throw new Error('Redis is not configured');
  const size = ['SCARD', VISITORS];
  const response = await fetch(settings.url + (id ? '/multi-exec' : ''), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(id ? [['SADD', VISITORS, id], size] : size),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`Redis request failed (${response.status})`);
  const payload = await response.json();
  if (id && ![0, 1].includes(payload?.[0]?.result)) throw new Error('Redis write failed');
  const value = id ? payload?.[1]?.result : payload?.result;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Invalid visitor total');
  }
  return value;
}

function clientIp(req) {
  for (const name of ['x-vercel-forwarded-for', 'x-forwarded-for', 'x-real-ip']) {
    const ip = String(req.headers[name] || '').split(',')[0].trim();
    if (isIP(ip)) return ip;
  }
  return null;
}

// Mobile devices can rotate the last 64 bits of IPv6 even on the same
// network. Group those addresses and map IPv4-in-IPv6 to ordinary IPv4.
function networkAddress(ip) {
  if (isIP(ip) === 4) return ip;
  const address = new SocketAddress({ address: ip, family: 'ipv6' }).address;
  if (address.startsWith('::ffff:') && isIP(address.slice(7)) === 4) return address.slice(7);
  const [left, right] = address.split('::');
  const head = left ? left.split(':') : [];
  const tail = right ? right.split(':') : [];
  const zeros = Array(8 - head.length - tail.length).fill('0');
  return [...head, ...zeros, ...tail].slice(0, 4).join(':') + '::/64';
}

async function recordVisit(ip) {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) throw new Error('Missing IP_HASH_SALT');
  const id = crypto.createHmac('sha256', salt).update(networkAddress(ip)).digest('hex');
  return countVisitors(id);
}

async function currentTotal() {
  return countVisitors();
}

module.exports = { hasStore, clientIp, recordVisit, currentTotal };
