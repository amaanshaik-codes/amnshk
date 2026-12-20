// All requests use an in-memory stand-in for the Upstash REST service.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const handler = require('./api/visitors');

Object.assign(process.env, {
  VERCEL_ENV: 'production',
  KV_REST_API_URL: 'https://store.test/',
  KV_REST_API_TOKEN: 'test-token',
  IP_HASH_SALT: 'test-secret',
});

const browser = {
  'user-agent': 'Mozilla/5.0 AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
  'sec-fetch-site': 'same-origin',
  'sec-fetch-dest': 'image',
  'x-vercel-forwarded-for': '192.0.2.1',
  host: 'example.org',
};

async function request(headers = {}, url = '/api/visitors?visit=1', method = 'GET') {
  const response = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    end(body) { this.body = body; },
  };
  await handler({ method, url, headers: { ...browser, ...headers } }, response);
  return response;
}

function fakeStore(t) {
  const members = new Set();
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const commands = JSON.parse(options.body);
    const size = ['SCARD', 'visitor:unique:v2'];
    if (url === 'https://store.test') {
      assert.deepEqual(commands, size);
      return Response.json({ result: members.size });
    }
    assert.equal(url, 'https://store.test/multi-exec');
    const id = commands[0][2];
    assert.deepEqual(commands, [['SADD', size[1], id], size]);
    assert.match(id, /^[0-9a-f]{64}$/);
    const added = members.has(id) ? 0 : 1;
    writes.push(id);
    members.add(id);
    return Response.json([{ result: added }, { result: members.size }]);
  });
  return writes;
}

test('fresh total, concurrent reloads, different visitors and read-only badge', async t => {
  const writes = fakeStore(t);
  const read = () => request({}, '/api/visitors');
  assert.match((await read()).body, /Visitors: 000000/);
  const responses = await Promise.all(Array.from({ length: 8 }, () => request()));
  for (const res of responses) {
    assert.match(res.body, /Visitors: 000001/);
    assert.match(res.headers['Cache-Control'], /no-store/);
  }
  const visit = ip => request({ 'x-vercel-forwarded-for': ip });
  assert.match((await visit('::ffff:192.0.2.1')).body, /Visitors: 000001/);
  assert.match((await visit('192.0.2.2, 203.0.113.1')).body, /Visitors: 000002/);
  assert.match((await visit('2001:0db8:0001:0000::1')).body, /Visitors: 000003/);
  assert.match((await visit('2001:db8:1::abcd')).body, /Visitors: 000003/);
  assert.match((await visit('2001:db8:1:1::abcd')).body, /Visitors: 000004/);
  assert.match((await read()).body, /Visitors: 000004/);
  assert.equal(new Set(writes).size, 4);
});

test('ignore non-page requests, bots, previews, prefetches and unknown addresses', async t => {
  const writes = fakeStore(t);
  for (const headers of [
    { 'user-agent': 'Googlebot/2.1' }, { 'user-agent': 'facebookexternalhit/1.1' },
    { 'user-agent': '' }, { 'user-agent': 'HeadlessChrome' },
    { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-dest': 'document' },
    { 'sec-purpose': 'prefetch;prerender' }, { purpose: 'prefetch' },
    { 'x-vercel-forwarded-for': 'unknown' }, { 'sec-fetch-site': undefined },
  ]) {
    assert.match((await request(headers)).body, /Visitors: 000000/);
  }
  await request({}, undefined, 'HEAD');
  assert.equal((await request({}, undefined, 'POST')).statusCode, 405);
  process.env.VERCEL_ENV = 'preview';
  await request();
  process.env.VERCEL_ENV = 'production';
  assert.equal(writes.length, 0);
  const legacy = await request({ 'sec-fetch-site': undefined, referer: 'https://example.org/games.html' });
  assert.match(legacy.body, /Visitors: 000001/);
});

test('fall back to a real read after a write error, never substitute zero for a failed read', async t => {
  t.mock.method(console, 'error', () => {});
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ result: 6 }));
  fetch.mock.mockImplementationOnce(async () => Response.json([{ error: 'write failed' }]));
  assert.match((await request()).body, /Visitors: 000006/);
  fetch.mock.mockImplementation(async () => Response.json({ error: 'unavailable' }));
  const down = await request();
  assert.match(down.body, /Visitors: unavailable/);
  assert.equal(down.headers['X-Counter-Source'], 'unavailable');
});

test('one request on first visibility, including pages without a footer', () => {
  const script = fs.readFileSync(require.resolve('./assets/visitors.js'), 'utf8');
  for (const webdriver of [false, true]) {
    const requests = [];
    class Image { set src(url) { requests.push(url); } }
    const document = Object.assign(new EventTarget(), {
      visibilityState: 'hidden', prerendering: true, querySelector: () => null,
    });
    vm.runInNewContext(script, { document, Image, navigator: { webdriver } });
    document.prerendering = false;
    document.dispatchEvent(new Event('prerenderingchange'));
    assert.deepEqual(requests, []);
    document.visibilityState = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
    assert.deepEqual(requests, [webdriver ? '/api/visitors' : '/api/visitors?visit=1']);
  }
});
