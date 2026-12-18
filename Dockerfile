FROM node:24-bookworm-slim AS frontend
WORKDIR /build
COPY live-streaming-frontend/package*.json ./
RUN npm ci
COPY live-streaming-frontend/ ./
RUN npm run build

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.mjs youtube.mjs copresenter.mjs ./
COPY live-streaming-frontend/src/live/presets.mjs ./live-streaming-frontend/src/live/presets.mjs
COPY --from=frontend /build/dist ./live-streaming-frontend/dist
USER node
ENV NODE_ENV=production
CMD ["npm","start"]
