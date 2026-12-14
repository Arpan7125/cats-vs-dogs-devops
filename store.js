// Where the votes are kept.
// MongoDB when MONGO_URL (Docker Compose) or DB_HOST + DB_USER + DB_PASSWORD (Kubernetes Secret) is set,
// otherwise in memory (unit tests and quick local runs).
const { MongoClient } = require('mongodb');

function memoryStore() {
  let votes = [];
  return {
    kind: 'memory',
    async add(animal) { votes.push({ animal, at: new Date() }); },
    async counts() {
      return {
        cats: votes.filter((v) => v.animal === 'cats').length,
        dogs: votes.filter((v) => v.animal === 'dogs').length,
      };
    },
    async removeOlderThan(date) {
      const before = votes.length;
      votes = votes.filter((v) => v.at >= date);
      return before - votes.length;
    },
    async ping() { return true; },
  };
}

function mongoUrl(env) {
  if (env.MONGO_URL) return env.MONGO_URL;
  if (!env.DB_HOST) return null;
  const user = encodeURIComponent(env.DB_USER || '');
  const pass = encodeURIComponent(env.DB_PASSWORD || '');
  return `mongodb://${user}:${pass}@${env.DB_HOST}:27017/catsdogs?authSource=admin`;
}

async function mongoStore(url) {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db('catsdogs');
  const votes = db.collection('votes');
  return {
    kind: 'mongodb',
    async add(animal) { await votes.insertOne({ animal, at: new Date() }); },
    async counts() {
      const [cats, dogs] = await Promise.all([
        votes.countDocuments({ animal: 'cats' }),
        votes.countDocuments({ animal: 'dogs' }),
      ]);
      return { cats, dogs };
    },
    async removeOlderThan(date) {
      return (await votes.deleteMany({ at: { $lt: date } })).deletedCount;
    },
    async ping() { await db.command({ ping: 1 }); return true; },
  };
}

module.exports = { memoryStore, mongoStore, mongoUrl };
