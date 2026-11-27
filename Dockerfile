# CVibe production image: the API serves the built SPA (single service) and renders resume PDFs
# with the Chromium installed here. Without Chromium the app still works and the editor falls
# back to browser printing, so this image is only needed for server-side PDFs.
#
#   docker build -t cvibe .
#   docker run --rm -p 8000:8000 --env-file <your production env file> cvibe
#
# Pinned Node version (the app needs >= 22.12). Bump deliberately and rerun the checks in README.
ARG NODE_IMAGE=node:22.23.5-bookworm-slim

# Build stage: install everything and build the SPA plus the SSR bundle used for PDFs.
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY backend/package.json backend/package-lock.json backend/
COPY frontend/vite-project/package.json frontend/vite-project/package-lock.json frontend/vite-project/
RUN npm ci --prefix backend --omit=dev --no-audit --no-fund \
 && npm ci --prefix frontend/vite-project --no-audit --no-fund
COPY shared shared
COPY frontend/vite-project frontend/vite-project
RUN npm --prefix frontend/vite-project run build

# Runtime stage: Node, Chromium and fonts; no compilers, no frontend dependencies.
# Measured with this image: about 310 MB idle and 540 MB peak while rendering four PDFs and
# reading a 3-page scan at once. It was killed at a 512 MB limit, so give it at least 1 GB
# (Render: Standard, 2 GB). With PDF_ENABLED=false the same load peaked at 380 MB.
FROM ${NODE_IMAGE}
# chromium: server-side PDFs. Liberation fonts are metric-compatible with Arial/Helvetica and
# Times New Roman (the templates' font stacks); DejaVu covers accented and other non-ASCII text.
# tini reaps Chromium's child processes and forwards signals.
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-dejavu-core tini ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
    SERVE_FRONTEND=true \
    PORT=8000 \
    PDF_CHROME_PATH=/usr/bin/chromium \
    PDF_CHROME_NO_SANDBOX=true
# Chromium's own sandbox needs user namespaces, which container platforms usually block; the
# renderer compensates by running offline with JavaScript disabled on HTML the app generated.
COPY --from=build /app/backend/node_modules backend/node_modules
COPY backend backend
COPY shared shared
COPY --from=build /app/frontend/vite-project/dist frontend/vite-project/dist
COPY --from=build /app/frontend/vite-project/dist-ssr frontend/vite-project/dist-ssr
# Run as the unprivileged "node" user that the base image provides; the app writes no files.
USER node
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "backend/server.js"]
