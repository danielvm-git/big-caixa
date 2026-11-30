# Livro-caixa — uma imagem: o site SvelteKit construído aqui, o Node serve site e API.
FROM node:24-slim AS build
WORKDIR /src
ARG GIT_SHA=unknown
ARG APP_VERSION=
ENV GITHUB_SHA=$GIT_SHA \
    APP_VERSION=$APP_VERSION
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-slim
# Produção: Coolify + Pocket ID OIDC nativo.
ENV NODE_ENV=production \
    PORT=3000 \
    CAIXA_DB=/data/caixa.db \
    OIDC_ISSUER=https://id.danielvm.net \
    OIDC_REDIRECT_URL=https://caixa.danielvm.net/auth/callback \
    OIDC_POST_LOGOUT_URL=https://caixa.danielvm.net/login/ \
    OIDC_REQUIRED_GROUP=household
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY server/ server/
COPY db/ db/
COPY --from=build /src/build build/
RUN mkdir /data && chown node:node /data
# uid 1000 (usuário "node" da imagem), o mesmo dono de /srv/caixa no host.
USER node
VOLUME /data
EXPOSE 3000
CMD ["node", "server/index.mjs"]
