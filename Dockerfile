FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY operations.js server.js refresh.py template.html engine.js analyst.js schema.sql snapshot.json ./
USER node
CMD ["node","server.js"]
