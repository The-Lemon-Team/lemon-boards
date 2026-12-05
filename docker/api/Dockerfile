FROM node:20-alpine AS builder
WORKDIR /workspace

# Shared LemonStack packages used through `file:` dependencies.
COPY lemon-boards/packages/boards-sdk/package.json lemon-boards/packages/boards-sdk/tsconfig.build.json ./lemon-boards/packages/boards-sdk/
COPY lemon-boards/packages/boards-sdk/src ./lemon-boards/packages/boards-sdk/src
COPY lemon-heroes/packages/heroes-sdk/package.json ./lemon-heroes/packages/heroes-sdk/
COPY lemon-heroes/packages/heroes-sdk/dist ./lemon-heroes/packages/heroes-sdk/dist
COPY lemon-actions/packages/core-combinator/package.json ./lemon-actions/packages/core-combinator/
COPY lemon-actions/packages/core-combinator/dist ./lemon-actions/packages/core-combinator/dist
COPY lemon-actions/packages/core-combinator-sdk/package.json ./lemon-actions/packages/core-combinator-sdk/
COPY lemon-actions/packages/core-combinator-sdk/dist ./lemon-actions/packages/core-combinator-sdk/dist
COPY lemon-actions/packages/lemon-media-hub-neurons/package.json ./lemon-actions/packages/lemon-media-hub-neurons/
COPY lemon-actions/packages/lemon-media-hub-neurons/dist ./lemon-actions/packages/lemon-media-hub-neurons/dist
COPY lemon-actions/packages/lemon-seasons-neurons/package.json ./lemon-actions/packages/lemon-seasons-neurons/
COPY lemon-actions/packages/lemon-seasons-neurons/dist ./lemon-actions/packages/lemon-seasons-neurons/dist

COPY lemon-boards/server/package.json lemon-boards/server/tsconfig.json lemon-boards/server/nest-cli.json ./lemon-boards/server/
COPY lemon-boards/server/src ./lemon-boards/server/src

RUN npm --prefix lemon-boards/packages/boards-sdk install --no-audit --no-fund \
  && npm --prefix lemon-boards/packages/boards-sdk run build \
  && cd lemon-boards/server \
  && npm install --no-audit --no-fund --install-links \
  && npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN mkdir -p uploads/media

COPY --from=builder /workspace/lemon-boards/server/package.json ./package.json
COPY --from=builder /workspace/lemon-boards/server/node_modules ./node_modules
COPY --from=builder /workspace/lemon-boards/server/dist ./dist

EXPOSE 3060
CMD ["node", "dist/main.js"]
