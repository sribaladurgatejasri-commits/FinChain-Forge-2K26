FROM node:22-bookworm-slim AS node_runtime
FROM python:3.12-slim-bookworm
WORKDIR /app
COPY --from=node_runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node_runtime /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm && \
    ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx && \
    apt-get update && apt-get install -y --no-install-recommends curl ca-certificates libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY ai-service/requirements.txt ai-service/requirements.txt
RUN pip install --no-cache-dir -r ai-service/requirements.txt
COPY . .
RUN npm run build && python ai-service/train_model.py && (cd blockchain && npx hardhat compile) && \
    chown -R 10001:10001 /app
USER 10001:10001
ENV PORT=10000 PYTHONUNBUFFERED=1
EXPOSE 10000
CMD ["bash","scripts/cloud-start.sh"]
