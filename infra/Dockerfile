FROM node:26-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json .npmrc ./
COPY packages/rules/package.json packages/rules/
COPY packages/schema/package.json packages/schema/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
RUN npx tsc -b apps/api && npm run build -w apps/web

FROM node:26-alpine AS api
ENV NODE_ENV=production
WORKDIR /repo
COPY package.json package-lock.json .npmrc ./
COPY packages/rules/package.json packages/rules/
COPY packages/schema/package.json packages/schema/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# better-auth brings tools to build and test. They never run here, and some have known problems.
RUN npm ci --omit=dev -w apps/api --no-audit --no-fund \
  && cd node_modules && rm -rf drizzle-kit @esbuild-kit esbuild @esbuild tsx vite vitest
COPY --from=build /repo/packages/rules/dist packages/rules/dist
COPY --from=build /repo/packages/schema/dist packages/schema/dist
COPY apps/api/drizzle apps/api/drizzle
COPY --from=build /repo/apps/api/dist apps/api/dist
WORKDIR /repo/apps/api
USER node
CMD ["node", "dist/main.js"]

FROM caddy:2-alpine AS web
COPY infra/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv
