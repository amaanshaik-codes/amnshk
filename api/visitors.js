// Visitor counter. Serves an SVG counter that the footer loads as an image.
//
// Each request that reaches this handler counts as one visit from the address
// that made it, and only the first visit from an address is counted - see
// lib/visits.js for the storage and the privacy rules (no cookies, no stored IP).
//
// The response is never cached, by us or by the browser, so the number a reader
// sees is the total including their own visit, effectively the moment they load
// the page.

const { hasStore, clientIp, recordVisit } = require('../lib/visits');

// The label and six digits fit the height and width of the web badges.
// Allow additional digits to widen the counter without clipping the total.
function counterSvg(count) {
  const number = String(Math.max(0, Math.floor(count))).padStart(6, '0');
  const width = 108 + (number.length - 6) * 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="24" viewBox="0 0 ${width} 24" role="img" aria-label="Visitors: ${number}">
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
  // No shared or browser cache: one visitor's request must never hand its total
  // to everyone else, and a reload has to reflect the live number.
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  let total = 0;
  if (hasStore()) {
    try {
      total = await recordVisit(clientIp(req));
    } catch (error) {
      console.error('visitor counter failed', error.message);
      total = 0;
    }
  } else {
    // No store (local preview, a fork): the badge still renders.
    console.warn('visitor counter has no store configured');
  }
  res.setHeader('X-Counter-Source', 'redis:visitor-total');
  res.send(counterSvg(total));
}

module.exports = handler;
module.exports.counterSvg = counterSvg;
