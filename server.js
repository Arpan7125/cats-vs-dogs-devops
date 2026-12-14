const { createApp } = require('./app');
const { memoryStore, mongoStore, mongoUrl } = require('./store');

const port = Number(process.env.PORT || 3000);

async function connect() {
  const url = mongoUrl(process.env);
  if (!url) return memoryStore();
  for (let attempt = 1; ; attempt++) {
    try {
      return await mongoStore(url);
    } catch (err) {
      if (attempt >= 20) throw err;
      console.log(`MongoDB not ready yet (attempt ${attempt}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function main() {
  const store = await connect();
  createApp(store).listen(port, () => {
    console.log(`cats-vs-dogs ${process.env.APP_VERSION || 'dev'} listening on port ${port} (storage: ${store.kind})`);
  });
}

process.on('SIGTERM', () => { console.log('SIGTERM received, shutting down'); process.exit(0); });
main().catch((err) => { console.error(err); process.exit(1); });
