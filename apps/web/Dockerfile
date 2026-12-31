FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 ROLEPROOF_STANDALONE=true
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/package.json
RUN npm ci --no-fund --no-audit
COPY apps/web ./apps/web
ARG ROLEPROOF_API_URL=http://api:8000
ARG NEXT_PUBLIC_BROWSER_HISTORY=true
ENV ROLEPROOF_API_URL=$ROLEPROOF_API_URL NEXT_PUBLIC_BROWSER_HISTORY=$NEXT_PUBLIC_BROWSER_HISTORY
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node","apps/web/server.js"]
