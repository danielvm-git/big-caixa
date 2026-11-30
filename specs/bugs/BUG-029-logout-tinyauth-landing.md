---
bug_id: BUG-029
status: fixed
severity: high
scope: auth
title: Sair fica na tela do Tinyauth em vez da landing do app
---

## Sintoma

Em produção (`TRUST_PROXY_USER`, `LOGOUT_URL=https://auth.danielvm.net/logout`), "Sair"
manda o utilizador para a UI de login do Tinyauth (`auth.danielvm.net/login`), não para a
landing do Livro-caixa (`/login/`).

## Causa raiz

Regressão UX do fix BUG-001: encerrar a sessão exige `GET` no logout do Tinyauth, que
sempre redireciona para `/login` no host de auth (comportamento upstream). O servidor
respondia `302` direto para esse URL; o browser ficava na borda de auth.

## Correção

- `GET /logout` em modo `proxy` com `LOGOUT_URL` absoluto devolve HTML mínimo: iframe
  oculto visita o logout do Tinyauth (limpa cookies) e `location.replace` volta para
  `LOGOUT_RETURN_URL` (padrão `/login/`).
- Access e `LOCAL_DEV` mantêm `302` simples.

## Verificação

`tests/server.test.ts` → `describe('logout')`, caso proxy/Tinyauth.