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
RUN npm ci --omit=dev -w apps/api --no-audit --no-fund
COPY --from=build /repo/packages/rules/dist packages/rules/dist
COPY --from=build /repo/packages/schema/dist packages/schema/dist
COPY apps/api/drizzle apps/api/drizzle
COPY --from=build /repo/apps/api/dist apps/api/dist
WORKDIR /repo/apps/api
USER node
CMD ["node", "dist/main.js"]

FROM caddy:2.11.9-alpine AS local-web
COPY infra/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv

# One certificate for every address needs a DNS record, and Caddy does not write in Route 53 alone.
FROM caddy:2.11.9-builder-alpine AS caddy
RUN xcaddy build --with github.com/caddy-dns/route53@v1.6.3

# The one of the server. The local system has no certificates, and does not wait for this.
FROM local-web AS web
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
