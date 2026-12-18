# Build from the repo root:  docker build -f relay-fallback/Dockerfile .
# For a Hugging Face Space (Docker SDK): push the repo with this file copied to the Space root as Dockerfile.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=optional --ignore-scripts || npm install --ignore-scripts
COPY lib ./lib
COPY relay-fallback ./relay-fallback
COPY tsconfig.json ./
ENV PORT=7860 NODE_ENV=production
EXPOSE 7860
USER node
CMD ["npx", "tsx", "relay-fallback/server.ts"]
