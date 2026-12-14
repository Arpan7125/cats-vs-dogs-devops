const express = require('express');
const os = require('os');
const promClient = require('prom-client');

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function createApp(store, env = process.env) {
  const app = express();

  // Prometheus metrics: Node.js process metrics plus request and vote counters.
  const register = new promClient.Registry();
  promClient.collectDefaultMetrics({ register });
  const requests = new promClient.Counter({
    name: 'http_requests_total', help: 'HTTP requests handled',
    labelNames: ['method', 'route', 'status'], registers: [register],
  });
  const votesCast = new promClient.Counter({
    name: 'catsdogs_votes_total', help: 'Votes cast', labelNames: ['animal'], registers: [register],
  });

  const settings = {
    title: env.APP_TITLE || 'Cats vs Dogs',
    env: env.APP_ENV || 'local',
    version: env.APP_VERSION || 'dev',
    retentionMinutes: Number(env.RETENTION_MINUTES || 60),
    dbUser: env.DB_USER || 'not set',
    adminToken: env.ADMIN_TOKEN || '',
  };

  app.use(express.urlencoded({ extended: false }));
  app.use((req, res, next) => {
    res.on('finish', () => requests.inc({
      method: req.method, route: req.route ? req.route.path : 'other', status: res.statusCode,
    }));
    next();
  });

  app.get('/', async (req, res) => {
    res.type('html').send(page(settings, await store.counts(), store.kind));
  });

  app.post('/vote/:animal', async (req, res) => {
    const animal = req.params.animal;
    if (!['cats', 'dogs'].includes(animal)) return res.status(400).send('vote for cats or dogs');
    await store.add(animal);
    votesCast.inc({ animal });
    res.redirect(303, '/');
  });

  app.get('/api/results', async (req, res) => {
    res.json({ ...(await store.counts()), version: settings.version, pod: os.hostname() });
  });

  // Used by the CronJob: removes votes older than RETENTION_MINUTES. Needs the admin token from the Secret.
  app.post('/api/cleanup', async (req, res) => {
    if (!settings.adminToken || req.get('x-admin-token') !== settings.adminToken) {
      return res.status(401).json({ error: 'missing or wrong admin token' });
    }
    const cutoff = new Date(Date.now() - settings.retentionMinutes * 60 * 1000);
    const removed = await store.removeOlderThan(cutoff);
    res.json({ removed, olderThanMinutes: settings.retentionMinutes });
  });

  app.get('/healthz', async (req, res) => {
    try { await store.ping(); res.send('ok'); } catch { res.status(503).send('database not reachable'); }
  });

  app.get('/metrics', async (req, res) => {
    res.type(register.contentType).send(await register.metrics());
  });

  return app;
}

// share of the total votes, rounded to a whole percent (0 when nobody has voted yet)
function percent(n, total) {
  return total ? Math.round((n * 100) / total) : 0;
}

// one line saying who is winning, shown above the cards
function leader(c) {
  if (c.cats === c.dogs) return "It's a tie";
  const diff = Math.abs(c.cats - c.dogs);
  return `${c.cats > c.dogs ? 'Cats' : 'Dogs'} are ahead by ${diff} vote${diff === 1 ? '' : 's'}`;
}

function card(key, emoji, name, n, total) {
  const p = percent(n, total);
  return `<form class="card ${key}" method="post" action="/vote/${key}">
    <div class="emoji">${emoji}</div><div class="name">${name}</div>
    <div class="count">${n}</div><div class="label">votes</div>
    <div class="pct">${p}%</div><div class="bar"><span style="width:${p}%"></span></div>
    <button>Vote ${name}</button></form>`;
}

function page(s, c, storage) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(s.title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box;margin:0}
body{font-family:"Segoe UI",system-ui,sans-serif;background:#f3efe6;color:#111;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px}
.wrap{width:min(920px,100%)}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #111;padding-bottom:14px;margin-bottom:24px}
h1{font-size:44px;letter-spacing:-.02em}
.tag{font:600 13px Consolas,monospace;border:2px solid #111;border-radius:99px;padding:4px 12px;background:#fff}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:22px}
.card{border:3px solid #111;border-radius:18px;padding:24px;box-shadow:6px 6px 0 #111;text-align:center}
.cats{background:#ffd8c2}.dogs{background:#c9e4ff}
.emoji{font-size:80px;line-height:1}
.name{font-size:28px;font-weight:700;margin:8px 0 2px}
.count{font:700 50px Consolas,monospace}
.label{font:600 12px Consolas,monospace;text-transform:uppercase;letter-spacing:.1em;opacity:.7}
button{margin-top:16px;font:700 18px "Segoe UI",sans-serif;padding:11px 28px;border:3px solid #111;border-radius:12px;background:#111;color:#fff;cursor:pointer}
.pct{font:700 22px Consolas,monospace;margin-top:10px}
.bar{height:14px;border:2px solid #111;border-radius:99px;background:#fff;margin-top:6px;overflow:hidden}
.bar span{display:block;height:100%;background:#111}
.leader{font:700 20px "Segoe UI",sans-serif;background:#111;color:#fff;border-radius:12px;padding:10px 16px;margin-bottom:20px;text-align:center}
.info{margin-top:26px;display:grid;grid-template-columns:repeat(5,1fr);border:2px solid #111;border-radius:12px;background:#fff;overflow:hidden}
.info div{padding:10px 12px;border-right:2px solid #111}.info div:last-child{border-right:0}
.info b{display:block;font:700 14px Consolas,monospace;margin-top:4px;word-break:break-all}
</style></head><body><div class="wrap">
<header><h1>${esc(s.title)}</h1><span class="tag">version ${esc(s.version)}</span></header>
<div class="leader">${esc(leader(c))}</div>
<div class="grid">${card('cats', '&#128049;', 'Cats', c.cats, c.cats + c.dogs)}${card('dogs', '&#128054;', 'Dogs', c.dogs, c.cats + c.dogs)}</div>
<div class="info">
  <div><span class="label">Environment</span><b>${esc(s.env)}</b></div>
  <div><span class="label">Served by pod</span><b>${esc(os.hostname())}</b></div>
  <div><span class="label">Storage</span><b>${esc(storage)}</b></div>
  <div><span class="label">DB user</span><b>${esc(s.dbUser)}</b></div>
  <div><span class="label">Total votes</span><b>${c.cats + c.dogs}</b></div>
</div></div></body></html>`;
}

module.exports = { createApp, percent, leader };
