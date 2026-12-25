# Kassa in one container. Data (database, keys) lives in /data: mount a volume there.

# The front page and docs, exported as static files (site/, Next.js + Fumadocs).
FROM node:24-slim AS site
WORKDIR /site
COPY site/package.json site/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY site ./
RUN npx next build

FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
COPY contracts/wasm ./contracts/wasm
COPY --from=site /site/out ./site/out
ENV KASSA_HOME=/data PORT=8080 NODE_ENV=production
EXPOSE 8080
# First start sets up the testnet accounts, vault and practice desk; later starts reuse /data.
CMD ["sh", "-c", "node --no-warnings src/cli.ts init && node --no-warnings src/cli.ts demo && exec node --no-warnings src/cli.ts up"]
