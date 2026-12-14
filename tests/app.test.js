const test = require('node:test');
const assert = require('node:assert');
const { createApp, percent, leader } = require('../app');
const { memoryStore } = require('../store');

async function start() {
  const server = createApp(memoryStore(), { APP_VERSION: 'test', ADMIN_TOKEN: 'test-token' }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

test('health check answers ok', async () => {
  const { server, url } = await start();
  const res = await fetch(`${url}/healthz`);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(await res.text(), 'ok');
  server.close();
});

test('home page shows both choices', async () => {
  const { server, url } = await start();
  const html = await (await fetch(url)).text();
  assert.match(html, /Vote Cats/);
  assert.match(html, /Vote Dogs/);
  server.close();
});

test('a vote is counted', async () => {
  const { server, url } = await start();
  const res = await fetch(`${url}/vote/cats`, { method: 'POST', redirect: 'manual' });
  assert.strictEqual(res.status, 303);
  const results = await (await fetch(`${url}/api/results`)).json();
  assert.strictEqual(results.cats, 1);
  assert.strictEqual(results.dogs, 0);
  server.close();
});

test('only cats or dogs can be voted for', async () => {
  const { server, url } = await start();
  const res = await fetch(`${url}/vote/hamsters`, { method: 'POST' });
  assert.strictEqual(res.status, 400);
  server.close();
});

test('cleanup needs the admin token', async () => {
  const { server, url } = await start();
  assert.strictEqual((await fetch(`${url}/api/cleanup`, { method: 'POST' })).status, 401);
  const ok = await fetch(`${url}/api/cleanup`, { method: 'POST', headers: { 'X-Admin-Token': 'test-token' } });
  assert.strictEqual(ok.status, 200);
  server.close();
});

test('metrics endpoint exposes the request counter', async () => {
  const { server, url } = await start();
  await fetch(`${url}/healthz`);
  const text = await (await fetch(`${url}/metrics`)).text();
  assert.match(text, /http_requests_total/);
  server.close();
});

test('percent of the total is rounded and safe with no votes', () => {
  assert.strictEqual(percent(0, 0), 0);
  assert.strictEqual(percent(1, 3), 33);
  assert.strictEqual(percent(2, 3), 67);
});

test('home page shows the vote share for each animal', async () => {
  const { server, url } = await start();
  for (const animal of ['cats', 'cats', 'cats', 'dogs']) {
    await fetch(`${url}/vote/${animal}`, { method: 'POST', redirect: 'manual' });
  }
  const html = await (await fetch(url)).text();
  assert.match(html, />75%</);
  assert.match(html, />25%</);
  server.close();
});
test('leader line says who is ahead', () => {
  assert.strictEqual(leader({ cats: 0, dogs: 0 }), "It's a tie");
  assert.strictEqual(leader({ cats: 3, dogs: 1 }), 'Cats are ahead by 2 votes');
  assert.strictEqual(leader({ cats: 4, dogs: 5 }), 'Dogs are ahead by 1 vote');
});

test('home page shows the leader banner', async () => {
  const { server, url } = await start();
  await fetch(`${url}/vote/dogs`, { method: 'POST', redirect: 'manual' });
  const html = await (await fetch(url)).text();
  assert.match(html, /Dogs are ahead by 1 vote/);
  server.close();
});