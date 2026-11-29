FROM node:22-alpine AS build
WORKDIR /app
COPY . .
RUN npm ci --include=dev
RUN npx vitest run tests/requestTimeout.test.ts
RUN npm run build
FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY tools/magic-preview-server.mjs ./tools/magic-preview-server.mjs
ENV NODE_ENV=production
USER node
CMD ["node","tools/magic-preview-server.mjs"]
