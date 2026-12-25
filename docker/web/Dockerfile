FROM node:20-alpine AS builder
WORKDIR /workspace

COPY lemon-boards/packages/boards-sdk/package.json lemon-boards/packages/boards-sdk/tsconfig.build.json ./lemon-boards/packages/boards-sdk/
COPY lemon-boards/packages/boards-sdk/src ./lemon-boards/packages/boards-sdk/src
COPY lemon-boards/packages/boards-sdk/dist ./lemon-boards/packages/boards-sdk/dist
COPY lemon-heroes/packages/heroes-sdk/package.json ./lemon-heroes/packages/heroes-sdk/
COPY lemon-heroes/packages/heroes-sdk/dist ./lemon-heroes/packages/heroes-sdk/dist
COPY lemon-themes/package.json ./lemon-themes/
COPY lemon-themes/dist ./lemon-themes/dist
COPY lemon-universal/packages/universe-ui/package.json ./lemon-universal/packages/universe-ui/
COPY lemon-universal/packages/universe-ui/src ./lemon-universal/packages/universe-ui/src
COPY lemon-globus/packages/globus-contracts/package.json ./lemon-globus/packages/globus-contracts/
COPY lemon-globus/packages/globus-contracts/src ./lemon-globus/packages/globus-contracts/src
COPY lemon-globus/packages/globus-core/package.json ./lemon-globus/packages/globus-core/
COPY lemon-globus/packages/globus-core/src ./lemon-globus/packages/globus-core/src
COPY lemon-globus/packages/globus-angular/package.json ./lemon-globus/packages/globus-angular/
COPY lemon-globus/packages/globus-angular/src ./lemon-globus/packages/globus-angular/src

COPY lemon-boards/web/package.json lemon-boards/web/angular.json lemon-boards/web/tsconfig.json lemon-boards/web/tsconfig.app.json lemon-boards/web/tailwind.config.js ./lemon-boards/web/

RUN npm --prefix lemon-boards/packages/boards-sdk install --no-audit --no-fund \
  && npm --prefix lemon-boards/packages/boards-sdk run build \
  && npm --prefix lemon-boards/web install --no-audit --no-fund --install-links \
  && ln -s /workspace/lemon-boards/web/node_modules /workspace/node_modules

COPY lemon-boards/web/src ./lemon-boards/web/src
COPY lemon-boards/web/public ./lemon-boards/web/public

RUN npm --prefix lemon-boards/web run build

FROM nginx:1.27-alpine
COPY lemon-boards/docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/lemon-boards/web/dist/lemon-boards-web/browser /usr/share/nginx/html
RUN chmod -R a+rX /usr/share/nginx/html
EXPOSE 80
