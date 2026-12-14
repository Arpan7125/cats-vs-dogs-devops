# Cats vs Dogs - DevOps ETE (2547116)

A small Node.js (Express) voting app used for the DevOps end-term exam. Votes are stored in MongoDB
(or in memory when no database is configured). The app exposes `/healthz` for probes and `/metrics`
for Prometheus.

- GitHub: https://github.com/Arpan7125/cats-vs-dogs-devops
- Docker Hub: https://hub.docker.com/r/arpan12348/cats-vs-dogs

## Run it

```bash
# locally (in-memory storage)
npm ci
npm test
npm start                 # http://localhost:3000

# with MongoDB, using Docker Compose
docker compose up -d      # http://localhost:3000
docker compose ps
docker compose down       # data stays in the mongo-data volume
```

## Endpoints

| Path | What it does |
|------|--------------|
| `GET /` | voting page (counts, percentages, who is ahead) |
| `POST /vote/cats`, `POST /vote/dogs` | cast a vote |
| `GET /api/results` | JSON totals |
| `POST /api/cleanup` | removes old votes (needs the `X-Admin-Token` header) |
| `GET /healthz` | health check |
| `GET /metrics` | Prometheus metrics |

## What is where

| Folder / file | Question |
|---------------|----------|
| `k8s/` | 1.a Deployment, Service, scaling, rolling update; 1.b Job, CronJob, ConfigMap, Secret |
| `helm/` | 1.b Helm chart |
| `.github/workflows/cicd.yml`, `deploy/` | 2.a CI/CD: build, test, push to GHCR, deploy to Kubernetes |
| `monitoring/` | 2.b Prometheus, Alertmanager, Grafana |
| `.github/workflows/ci.yml` | 3 CI on every push: install, build check, tests |
| `Dockerfile`, `docker-compose.yml` | 3 image and Node.js + MongoDB stack |

## Configuration

| Variable | Default | Used for |
|----------|---------|----------|
| `PORT` | 3000 | HTTP port |
| `MONGO_URL` | - | MongoDB connection string (Compose) |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD` | - | MongoDB from a Kubernetes Secret |
| `APP_TITLE`, `APP_ENV`, `APP_VERSION` | Cats vs Dogs, local, dev | shown on the page |
| `RETENTION_MINUTES` | 60 | cleanup age |
| `ADMIN_TOKEN` | - | protects `/api/cleanup` |
