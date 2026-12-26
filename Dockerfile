# Kassa in one container. Data (database, keys) lives in /data: mount a volume there.

# The front page and docs, exported as static files (site/, Next.js + Fumadocs).
FROM node:24-slim AS site
WORKDIR /app
# The docs use kassa-kit/react straight from ../src, so the stage holds src and its one dependency too.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY src ./src
COPY site/package.json site/package-lock.json ./site/
RUN cd site && npm ci --no-audit --no-fund \
 && cd /app && mkdir -p node_modules/@types && ln -s ../site/node_modules/react node_modules/react && ln -s ../../site/node_modules/@types/react node_modules/@types/react
COPY site ./site
RUN cd site && npx next build

FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
COPY contracts/wasm ./contracts/wasm
COPY --from=site /app/site/out ./site/out
ENV KASSA_HOME=/data PORT=8080 NODE_ENV=production
EXPOSE 8080
# First start sets up the testnet accounts, vault and practice desk; later starts reuse /data.
CMD ["sh", "-c", "node --no-warnings src/cli.ts init && node --no-warnings src/cli.ts demo && exec node --no-warnings src/cli.ts up"]
