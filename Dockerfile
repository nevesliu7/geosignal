FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS production-dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS app-runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S signalgeo && adduser -S signalgeo -G signalgeo && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=builder --chown=signalgeo:signalgeo /app/.next/standalone ./
COPY --from=builder --chown=signalgeo:signalgeo /app/db ./db
COPY --from=builder --chown=signalgeo:signalgeo /app/scripts ./scripts
USER signalgeo
EXPOSE 3000
CMD ["node", "server.js"]

FROM node:22-alpine AS worker-runtime
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S signalgeo && adduser -S signalgeo -G signalgeo && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=production-dependencies --chown=signalgeo:signalgeo /app/node_modules ./node_modules
COPY --from=builder --chown=signalgeo:signalgeo /app/lib ./lib
COPY --from=builder --chown=signalgeo:signalgeo /app/worker.ts ./worker.ts
COPY --from=builder --chown=signalgeo:signalgeo /app/package.json ./package.json
USER signalgeo
CMD ["node", "--import", "tsx", "worker.ts"]
