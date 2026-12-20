// The public badge is read-only unless a visible page requests a visit.
const { hasStore, clientIp, recordVisit, currentTotal } = require('../lib/visits');

const automated = /bot|crawl|spider|preview|headless|lighthouse|pagespeed|pingdom|uptime|monitor|facebookexternalhit|slurp|unfurl|curl\/|wget\/|python-|go-http-client|node-fetch|axios\//i;

function isPageView(req) {
  const headers = req.headers;
  if (req.method !== 'GET') return false;
  const visit = req.query?.visit ?? new URL(req.url, 'https://localhost').searchParams.get('visit');
  if (visit !== '1') return false;
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') return false;
  const agent = headers['user-agent'];
  if (!agent || automated.test(agent)) return false;
  if (/prefetch|prerender/i.test([headers.purpose, headers['sec-purpose'], headers['x-purpose']].join(' '))) return false;
  if (headers['sec-fetch-dest'] && headers['sec-fetch-dest'] !== 'image') return false;
  if (headers['sec-fetch-site']) return headers['sec-fetch-site'] === 'same-origin';
  // Older browsers can omit Fetch Metadata headers.
  try {
    return new URL(headers.referer).host === headers.host;
  } catch {
    return false;
  }
}

// The label and six digits fit the height and width of the web badges.
// Allow additional digits to widen the counter without clipping the total.
function counterSvg(count) {
  const number = count === null ? '------' : String(Math.max(0, Math.floor(count))).padStart(6, '0');
  const width = 108 + (number.length - 6) * 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="24" viewBox="0 0 ${width} 24" role="img" aria-label="Visitors: ${count === null ? 'unavailable' : number}">
  <rect width="${width}" height="24" fill="#182749"/>
  <rect x="55" y="1" width="${width - 56}" height="22" fill="#fbfaf3"/>
  <g font-family="Courier New, monospace" font-weight="bold" text-anchor="middle">
    <text x="27.5" y="15.5" font-size="10" fill="white">VISITORS</text>
    <text x="${(width + 54) / 2}" y="16" font-size="12" fill="#182749">${number}</text>
  </g>
</svg>`;
}

async function handler(req, res) {
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.statusCode = 405;
    return res.end();
  }

  let total = null;
  if (hasStore()) {
    const ip = isPageView(req) && clientIp(req);
    if (ip) {
      try {
        total = await recordVisit(ip);
      } catch (error) {
        console.error('visitor counter write failed', error.message);
      }
    }
    if (total === null) {
      try {
        total = await currentTotal();
      } catch (error) {
        console.error('visitor counter read failed', error.message);
      }
    }
  } else {
    console.warn('visitor counter has no store configured');
  }

  res.setHeader('X-Counter-Source', total === null ? 'unavailable' : 'redis:unique-visitors');
  res.end(req.method === 'HEAD' ? undefined : counterSvg(total));
}

module.exports = handler;
module.exports.counterSvg = counterSvg;
