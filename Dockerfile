# Cats vs Dogs web app - small production image
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# install dependencies first so this layer is cached when only the code changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY app.js store.js server.js ./

ARG APP_VERSION=1.0
ENV APP_VERSION=${APP_VERSION} \
    PORT=3000

EXPOSE 3000
USER node

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1

CMD ["node", "server.js"]
