# Deploy (Coolify no Oracle)

Produção: **Coolify** em `https://paas.danielvm.net`, domínio `https://caixa.danielvm.net`,
**Tinyauth** (`tinyauth@file` no Traefik). Kamal, Tailscale e Cloudflare Access neste app
foram descontinuados (2026-11).

## Caminho

1. Push na `main` → workflow **Test Build Release**: testes, build, imagem `linux/arm64` em
   `ghcr.io/danielvm-git/big-caixa:<sha>` (atestação de proveniência) + artefato `deploy-meta`.
2. No **Coolify**, o serviço **caixa** puxa a imagem do registry (tag/digest do deploy ou
   watch na `main`). Volume persistente: `/srv/caixa` → `/data` (`CAIXA_DB=/data/caixa.db`).
3. Conferir saúde: `bash scripts/health.sh` com `SITE_URL=https://caixa.danielvm.net` (exige
   sessão Tinyauth no browser ou headers de proxy em ambiente de teste).

## Variáveis do container

A imagem (`Dockerfile`) já define o modo Tinyauth e o logout. O Coolify só precisa sobrescrever
se o destino de auth mudar.

| Variável            | Obrigatória | Valor em produção                                                |
| ------------------- | ----------- | ---------------------------------------------------------------- |
| `CAIXA_DB`          | sim         | `/data/caixa.db` (volume)                                        |
| `PORT`              | sim         | `3000`                                                           |
| `TRUST_PROXY_USER`  | sim         | `true` (confia em `Remote-User` / `Remote-Email` do ForwardAuth) |
| `LOGOUT_URL`        | sim         | `https://auth.danielvm.net/logout`                               |
| `LOGOUT_RETURN_URL` | não         | `/login/` (padrão)                                               |

Legado (só se voltar a usar JWT do Access no app, sem Tinyauth na frente):

| `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `CAIXA_ALLOWED_EMAILS` |

## Conferir logout

Com sessão ativa, **Conta → Sair** deve abrir a página intersticial `GET /logout` (HTML com
iframe para o Tinyauth) e depois `/login/`. Sem `LOGOUT_URL`, o servidor responde **501** e a
sessão da borda permanece — sintoma: voltar ao site já “logado”.

## Arquivo legado

`config/deploy.yml` — Kamal 2 (não usado). Mantido só como referência histórica.
