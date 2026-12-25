# Kassa in one container. Data (database, keys) lives in /data: mount a volume there.
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
COPY contracts/wasm ./contracts/wasm
ENV KASSA_HOME=/data PORT=8080 NODE_ENV=production
EXPOSE 8080
# First start sets up the testnet accounts, vault and practice desk; later starts reuse /data.
CMD ["sh", "-c", "node --no-warnings src/cli.ts init && node --no-warnings src/cli.ts demo && exec node --no-warnings src/cli.ts up"]
