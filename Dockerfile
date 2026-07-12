FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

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
COPY --from=builder --chown=signalgeo:signalgeo /app/dist/worker.cjs ./worker.cjs
USER signalgeo
CMD ["node", "worker.cjs"]
