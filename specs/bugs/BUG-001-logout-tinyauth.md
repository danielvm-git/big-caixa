---
bug_id: BUG-001
status: fixed
severity: high
scope: auth
title: Botão Sair volta para a landing e não encerra a sessão atrás do Tinyauth
---

## Sintoma

Em `https://caixa.danielvm.net/hoje/`, "Sair" leva à landing page e o usuário continua logado.

## Causa raiz

`Book.signOut()` (`src/lib/livro/book.svelte.ts`) mandava sempre para
`/cdn-cgi/access/logout`. Essa rota só existe quando o Cloudflare Access está na borda.
Desde `db7ab70` a produção usa Tinyauth (`TRUST_PROXY_USER=true`, login em
`auth.danielvm.net`). A requisição chega ao servidor Node, que não tem a rota e serve
`200.html` (fallback da SPA), ou seja, a landing. O cookie do Tinyauth continua válido.

Confirmado em produção: `GET /cdn-cgi/access/logout` sem sessão → 307 para
`auth.danielvm.net/login?redirect_uri=…/cdn-cgi/access/logout` (é o Tinyauth, não o Access).

## Correção

- `server/logout.mjs`: `logoutUrl(env)` escolhe o destino. `LOGOUT_URL` vence; sem ela,
  Access → `/cdn-cgi/access/logout`, `LOCAL_DEV` → `/login/`, proxy → `null`.
- `server/app.mjs`: `GET /logout` → 302 para esse destino, ou 501 se não houver
  (falha visível em vez da landing).
- O cliente agora vai para `/logout`.

## Ação na produção

Definir `LOGOUT_URL=https://auth.danielvm.net/logout` no container (junto com
`TRUST_PROXY_USER=true`). Sem isso, "Sair" mostra 501.

## Verificação

`tests/server.test.ts` → `describe('logout')`.
