# Imagem para rodar o bot na nuvem (Koyeb, Render, Fly.io ou qualquer lugar com Docker).
FROM node:22-bookworm-slim

# FFmpeg do Debian já vem com libwebp, libopus e libx264. yt-dlp é a reserva para links.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 ca-certificates curl \
 && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
 && chmod +x /usr/local/bin/yt-dlp \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY . .

# Na nuvem a atualização automática fica desligada: para atualizar, faça um novo deploy.
ENV NODE_ENV=production \
    AUTO_UPDATE=false \
    NO_COLOR=1 \
    MAX_PARALLEL=1 \
    PORT=8000

EXPOSE 8000
CMD ["node", "deploy/servidor.mjs"]
