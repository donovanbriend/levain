# Levain : une seule image (API NestJS + front React compilé, servi par l'API).
FROM node:24-alpine AS build
WORKDIR /app
COPY api/package.json api/package-lock.json api/
COPY web/package.json web/package-lock.json web/
RUN cd api && npm ci && cd ../web && npm ci
COPY api api
COPY web web
RUN cd web && npm run build && cd ../api && npm run build && npm prune --omit=dev

FROM node:24-alpine
ENV NODE_ENV=production PORT=3012
WORKDIR /app
COPY --from=build /app/api/node_modules api/node_modules
COPY --from=build /app/api/dist api/dist
COPY --from=build /app/api/sql api/sql
COPY --from=build /app/api/package.json api/package.json
COPY --from=build /app/web/dist web/dist
USER node
EXPOSE 3012
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3012/healthz || exit 1
CMD ["node", "api/dist/main.js"]
