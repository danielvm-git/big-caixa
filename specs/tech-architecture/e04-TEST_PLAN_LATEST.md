# Test Design: e04-onda-4 — Rede de testes do UAT

Fonte: [specs/verifications/UAT-caixa.md](../verifications/UAT-caixa.md) (65 testes manuais).
Meta: cada teste do UAT que **pode** ser automatizado vira um cenário automático no
nível mais baixo possível. O UAT manual fica só com o que precisa de olho humano.

## 0. Ponto de partida

### O que existe hoje

| Arquivo                                                                       | Nível                                     | Cobre do UAT                                      |
| ----------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------- |
| `tests/server.test.ts`                                                        | API real + SQLite temporário              | parte de 35, 37, 46, 50 (só servidor)             |
| `tests/ledger.test.ts`, `resumo-devem.test.ts`                                | unidade                                   | parte de 18, 22, 44, 50                           |
| `tests/read-model-client.test.ts`                                             | unidade (fetch simulado)                  | parte de 37, 41                                   |
| `tests/ui-money.test.ts`, `livro-format.test.ts`, `smoke.test.ts`             | unidade                                   | formatação; nada de UAT direto                    |
| `tests/ui-routing.test.ts`, `ui-taxonomy.test.ts`, `ui-views-hygiene.test.ts` | **leitura do código-fonte** (`toContain`) | 2, 7, 15, 56, só como "o texto existe no arquivo" |
| `tests/e2e/journey.spec.ts`                                                   | Playwright, **modo mock**                 | 1, 8, 28 (com dados de exemplo)                   |

### Os três buracos

1. **O e2e não vê o livro real.** Ele roda com `VITE_AUTH_MODE=mock`, que usa os
   dados de exemplo do protótipo. Quase todo o UAT é sobre o comportamento **com
   ledger real** (`s.ledger` preenchido), que é outro caminho de código em
   `book.svelte.ts`. Hoje esse caminho não tem nenhum teste de tela.
2. **Os testes de UI leem o código, não o comportamento.** `toContain('<Money')`
   passa mesmo se o valor não ficar borrado. Eles não pegariam nenhum dos achados
   do anexo do UAT.
3. **A lógica de tela vive em `Book.view()` e não tem teste.** São ~1.400 linhas
   (`renderVals`) que calculam rótulos, totais, listas e ações. Dá para testar
   isso em Vitest, sem navegador, montando um `Book` com um `Ledger` de fábrica.

## 1. Níveis de teste

| Sigla | Nível    | Ferramenta                                                                                                                                                 | Custo   |
| ----- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **U** | Unidade  | Vitest, funções puras (`ledger.ts`, `catalog.ts`, `filters.ts`)                                                                                            | ms      |
| **S** | Store    | Vitest: `new Book()`, `book.setState({ ledger: ledgerFactory(...) })`, asserções em `book.view()`. Já funciona (`ui-routing.test.ts` importa `.svelte.ts`) | ms      |
| **A** | API      | Vitest + `createApp` + SQLite temporário (padrão de `server.test.ts`)                                                                                      | ~50 ms  |
| **E** | E2E real | Playwright, projeto novo `real`: **build de produção** + `node server/index.mjs` com `LOCAL_DEV=true` e SQLite semeado                                     | s       |
| **M** | Manual   | Continua no `UAT-caixa.md`                                                                                                                                 | minutos |

Regra: **empurrar para baixo.** E só entra quando o comportamento depende do DOM,
do roteador do SvelteKit, do teclado ou do caminho tela → API → SQLite → tela.

## 2. Matriz de risco e cenários

Risco: **P0** = dinheiro errado, dado perdido, privacidade ou acesso · **P1** =
fluxo principal quebrado · **P2** = tela secundária · **P3** = cosmético ou
conveniência.

Coluna **Hoje**: ✅ coberto · ◐ parcial · — nada · ✗ **deve falhar hoje** (achado do
anexo do UAT; entra como `it.fails` / `test.fail()`, ver §2.9).

### 2.1 e04s01 — Fixtures e harness (sem cenário de UAT; habilita o resto)

| Scenario ID     | Comportamento                                                                                                                      | Risco | Nível | Alvo                                    |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----- | ----- | --------------------------------------- |
| SC-e04s01-P0-01 | `seedDb(path, scenario)` cria um SQLite com o schema e o cenário pedido; dois chamados com o mesmo cenário dão o mesmo `bootstrap` | P0    | A     | `tests/fixtures/seed.ts`                |
| SC-e04s01-P0-02 | `ledgerFactory()` produz um `Ledger` igual ao que `fetchLedger()` monta a partir do `bootstrap` do mesmo cenário                   | P0    | A     | `tests/fixtures/ledger-factory.test.ts` |
| SC-e04s01-P1-03 | Projeto Playwright `real` sobe build de produção + servidor + banco semeado, e `/up` responde                                      | P1    | E     | `playwright.config.ts`                  |

### 2.2 e04s02 — API e escrita (UAT 35–37, 41–42, 46, 50–51, 63)

| Scenario ID     | Comportamento                                                                                                       | UAT    | Risco | Nível | Hoje | Alvo                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------- | ------ | ----- | ----- | ---- | --------------------------------------------------------- |
| SC-e04s02-P0-01 | `atualizar_ai_subscription` com só `renewal_date` não muda `balance_usd` nem `month_spent_usd`                      | 42     | P0    | A     | —    | `tests/server.test.ts`                                    |
| SC-e04s02-P0-02 | Modal de IA com saldo **vazio** não envia `balance_usd: 0` (o cliente manda `undefined`)                            | 42     | P0    | U     | ✗    | `read-model-client.test.ts` + extrair `payloadEdicaoAi()` |
| SC-e04s02-P0-03 | `atualizar_ai_subscription` grava e a leitura `ai_subscriptions` devolve o valor novo                               | 41     | P0    | A     | —    | `tests/server.test.ts`                                    |
| SC-e04s02-P0-04 | `reclassificar_entrada` move o valor: `entradas` do mês sai de "a classificar" e entra no tipo novo                 | 37     | P0    | A     | ◐    | `tests/server.test.ts`                                    |
| SC-e04s02-P1-05 | `upsert_pessoa` com `nome` vazio ou só espaços → 400                                                                | 46     | P1    | A     | —    | `tests/server.test.ts`                                    |
| SC-e04s02-P1-06 | `saveNovaPessoa` com nome vazio não chama a escrita (nada de "Nova pessoa")                                         | 46     | P1    | S     | ✗    | `tests/book-store.test.ts`                                |
| SC-e04s02-P1-07 | Escrita que falha: `gravarPessoa` mostra o toast "Não foi possível gravar agora" e mantém `modalAm` aberto e o nome | 63     | P1    | S     | —    | `tests/book-store.test.ts`                                |
| SC-e04s02-P0-08 | `vinculos`: Total concedido − devolvido = saldo em aberto, para um cenário com amortização parcial                  | 50, 51 | P0    | A + U | ◐    | `server.test.ts`, `resumo-devem.test.ts`                  |
| SC-e04s02-P1-09 | `entradas` / `entradas_transacoes`: "Total do mês" = soma das linhas do mês                                         | 35, 36 | P1    | A     | ◐    | `tests/server.test.ts`                                    |

### 2.3 e04s03 — Lógica de tela (`Book.view()` e `ledger.ts`) (UAT 2–3, 7–11, 15, 17–20, 22–23, 25, 27, 43–44, 49, 52, 56–57)

| Scenario ID     | Comportamento                                                                                                                                               | UAT            | Risco | Nível | Hoje | Alvo                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----- | ----- | ---- | --------------------------------------------------------------- |
| SC-e04s03-P2-01 | `view().nav`: 5 grupos; só o grupo da rota atual tem `open`; o item atual tem `fw: 600`                                                                     | 2              | P2    | S     | ◐    | `book-store.test.ts` (substitui o `toContain` de `ui-taxonomy`) |
| SC-e04s03-P2-02 | `view().crumb` = "Entender › Fluxo de caixa" na rota `fluxo`                                                                                                | 3              | P2    | S     | —    | `book-store.test.ts`                                            |
| SC-e04s03-P2-03 | `view().showLedgerContext` só nas rotas de `LEDGER_ROUTES`                                                                                                  | 7              | P2    | S     | ◐    | `book-store.test.ts`                                            |
| SC-e04s03-P1-04 | `cyclePer` com ledger em nov/2026: "Novembro 2026" → "Outubro 2026" → "Ano 2026" → volta                                                                    | 8              | P1    | S     | —    | `book-store.test.ts`                                            |
| SC-e04s03-P1-05 | Ledger em jan/2027: o 2º período é "Dezembro 2026", não "Janeiro 2027"                                                                                      | 8              | P1    | S     | ✗    | `book-store.test.ts`                                            |
| SC-e04s03-P0-06 | Total do escopo "Casa" ≤ total de "Casa, pessoal e família", e a soma dos escopos = total geral                                                             | 9              | P0    | U     | —    | `ledger.test.ts` (`linhas`, `somaPorEscopo`)                    |
| SC-e04s03-P1-07 | Base "Competência" muda o total de um mês com compra parcelada                                                                                              | 10             | P1    | S     | ✗    | `book-store.test.ts` (hoje `base` só troca o rótulo)            |
| SC-e04s03-P1-08 | Período "Outubro" escolhido em Hoje vale na rota `mes` (`chavesAtivas` = outubro)                                                                           | 11             | P1    | S     | ✗    | `book-store.test.ts` (hoje `mes` usa `state.mes`, não `per`)    |
| SC-e04s03-P0-09 | Com `priv: true`, todo `<Money>` aplica o blur e as views antigas recebem `bl = 'filter:blur(7px);'`                                                        | 15             | P0    | S + E | ◐    | `book-store.test.ts` + E em 2.4                                 |
| SC-e04s03-P2-10 | Saudação por hora (fake timers 09h/15h/21h) e nome "Daniel" com ledger real                                                                                 | 17             | P2    | S     | —    | `book-store.test.ts`                                            |
| SC-e04s03-P0-11 | "Custo de vida até agora" (com `cnt = 1`) = soma do mês em `resumoMes` no mesmo escopo                                                                      | 18             | P0    | S     | —    | `book-store.test.ts`                                            |
| SC-e04s03-P1-12 | Com ledger real, `view()` não expõe os textos fixos do protótipo (lista de proibidos: "R$ 4.812", "Rafael", "Outubro fechado", "Solte aqui", "R$ 8.214,60") | 19, 25, 53, 57 | P1    | S     | ◐    | `book-store.test.ts` (varre o JSON de `view()`)                 |
| SC-e04s03-P0-13 | "A receber" de Hoje = `resumoDevem(vinculos).aReceber`                                                                                                      | 20             | P0    | S     | —    | `book-store.test.ts`                                            |
| SC-e04s03-P1-14 | `visaoGeralAno`: Consolidado ≥ Casa e ≥ Pessoal, por categoria                                                                                              | 22             | P1    | U     | ◐    | `ledger.test.ts`                                                |
| SC-e04s03-P2-15 | `collapseAllDivisoes` / `expandAllDivisoes` / `toggleDivisao` mudam `collapsedDivisoes` como esperado                                                       | 23             | P2    | S     | —    | `book-store.test.ts`                                            |
| SC-e04s03-P1-16 | Filtros rápidos de Compras (`pend`, `sub`, `parc`, `extra`) só deixam linhas do tipo; clicar de novo desliga                                                | 27             | P1    | S     | —    | `book-store.test.ts` (`visRows()`)                              |
| SC-e04s03-P1-17 | `metas503020`: N + D + F ≈ 100%; "outros" e "cartao_sem_detalhe" ficam fora                                                                                 | 43             | P1    | U     | —    | `ledger.test.ts`                                                |
| SC-e04s03-P2-18 | `carregarAno`: meses passados `projetado: false`, futuros `true`; o controle "Cortar X%" muda a economia linearmente                                        | 44             | P2    | U + S | ◐    | `ledger.test.ts`, `book-store.test.ts`                          |
| SC-e04s03-P2-19 | Custo da casa muda com o período                                                                                                                            | 49             | P2    | S     | —    | `book-store.test.ts`                                            |
| SC-e04s03-P1-20 | Número de pendências = linhas do filtro "Sem classificação"                                                                                                 | 52             | P1    | S     | —    | `book-store.test.ts`                                            |
| SC-e04s03-P2-21 | Rótulo "Fechar {mês anterior}" para ledger em nov e em jan                                                                                                  | 56             | P2    | S     | ◐    | `book-store.test.ts` (substitui o teste de taxonomia)           |
| SC-e04s03-P2-22 | Fechamento com ledger real: `cs.summary` no passo 0 e o rótulo do passo coerente com o número real de passos                                                | 57             | P2    | S     | ✗    | `book-store.test.ts`                                            |
| SC-e04s03-P2-23 | Busca ⌘K: filtra por texto, no máximo 9 itens, inclui todas as telas com rota (inclusive Ano)                                                               | 12, 44         | P2    | S     | ✗    | `book-store.test.ts` (hoje Ano fica de fora)                    |

### 2.4 e04s04 — E2E real: casca, navegação e cabeçalho (UAT 1, 4–6, 12–16, 59–61)

| Scenario ID     | Comportamento                                                                                                                          | UAT    | Risco | Nível | Hoje     | Alvo                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----- | ----- | -------- | ----------------------------------------------------- |
| SC-e04s04-P1-01 | `/` → `/hoje/`; sem "Carregando…" depois de 3 s; 5 grupos na barra lateral                                                             | 1      | P1    | E     | ◐ (mock) | `tests/e2e/real/shell.spec.ts`                        |
| SC-e04s04-P1-02 | Link direto `/devem/` abre a tela e marca "Nossa casa"; voltar do navegador volta                                                      | 4      | P1    | E     | —        | `shell.spec.ts`                                       |
| SC-e04s04-P1-03 | Recarregar em `/mes/` continua em Mês                                                                                                  | 5      | P1    | E     | —        | `shell.spec.ts`                                       |
| SC-e04s04-P2-04 | Rota desconhecida não fica em branco nem presa em "Carregando…"                                                                        | 6      | P2    | E     | —        | `shell.spec.ts`                                       |
| SC-e04s04-P2-05 | ⌘K abre com foco no campo; digitar filtra; clicar navega e fecha; Esc e clique fora fecham                                             | 12–14  | P2    | E     | —        | `header.spec.ts`                                      |
| SC-e04s04-P0-06 | Privacidade: com o modo ligado, em Hoje, Mês, Compras, Devem, Entradas e IA, **nenhum** texto `R$`/`$` visível fica sem `filter: blur` | 15     | P0    | E     | —        | `header.spec.ts` (varre o DOM com `getComputedStyle`) |
| SC-e04s04-P3-07 | Tema: `data-theme` / tokens mudam e persistem ao navegar                                                                               | 16     | P3    | E     | —        | `header.spec.ts`                                      |
| SC-e04s04-P2-08 | Conta mostra o e-mail de `/api/me`; "Simular sessão expirada" → aviso → "Entrar de novo" mantém a rota                                 | 59, 60 | P2    | E     | —        | `conta.spec.ts`                                       |
| SC-e04s04-P2-09 | Sair, em modo local, vai para `/login/`                                                                                                | 61     | P2    | E     | —        | `conta.spec.ts`                                       |

### 2.5 e04s05 — E2E real: telas com dados (UAT 21, 24–26, 28–30, 34, 36, 38–40, 45, 47–48, 53–55, 58)

Cada tela ganha **um** teste de fumaça com o livro real (abre, mostra um valor
conhecido do cenário semeado, a interação principal funciona). A lógica já está
coberta em S/U; aqui só se confere a ligação entre as partes.

| Scenario ID     | Comportamento                                                                                      | UAT    | Risco | Nível | Hoje     | Alvo                                          |
| --------------- | -------------------------------------------------------------------------------------------------- | ------ | ----- | ----- | -------- | --------------------------------------------- |
| SC-e04s05-P1-01 | Hoje: "Precisa de você" → Pendências; o botão de fechamento abre a tela cheia                      | 21     | P1    | E     | —        | `telas.spec.ts`                               |
| SC-e04s05-P2-02 | Fluxo: o diagrama mostra os nós do `sankey` semeado; clicar num nó navega                          | 24     | P2    | E     | —        | `telas.spec.ts`                               |
| SC-e04s05-P1-03 | Mês → categoria → "Ver as compras de X" abre Compras com a etiqueta de filtro; × limpa             | 25, 26 | P1    | E     | —        | `telas.spec.ts`                               |
| SC-e04s05-P1-04 | Compras: ↓↓↓↑ + Enter abre o painel da 3ª linha; Esc fecha                                         | 28, 30 | P1    | E     | ◐ (mock) | `compras.spec.ts`                             |
| SC-e04s05-P1-05 | Painel mostra a conta **real** da compra semeada (`BB Conjunta`)                                   | 29     | P1    | E     | ✗        | `compras.spec.ts`                             |
| SC-e04s05-P2-06 | Período sem compras → "Sem dados nesse período" + "Tentar de novo"                                 | 34     | P2    | E     | —        | `compras.spec.ts`                             |
| SC-e04s05-P1-07 | Entradas: clicar numa célula abre a gaveta; o filtro de texto filtra; ✕ / Esc / clique fora fecham | 36     | P1    | E     | —        | `entradas.spec.ts`                            |
| SC-e04s05-P2-08 | Viagens: trocar o ano muda o título; clicar na viagem semeada mostra as compras vinculadas         | 38, 39 | P2    | E     | —        | `telas.spec.ts`                               |
| SC-e04s05-P2-09 | IA: 4 cartões; a busca filtra a tabela de preços                                                   | 40     | P2    | E     | —        | `ia.spec.ts`                                  |
| SC-e04s05-P2-10 | Pessoas agrupadas por círculo; clicar abre a ficha da pessoa com o nome                            | 45, 47 | P2    | E     | ✗        | `casa.spec.ts` (`/pessoa/` mostra texto fixo) |
| SC-e04s05-P3-11 | Mapa: o assistente passa pelos 3 passos                                                            | 48     | P3    | E     | —        | `casa.spec.ts`                                |
| SC-e04s05-P2-12 | Importar mostra o histórico semeado e não mostra "Solte aqui"                                      | 53     | P2    | E     | —        | `telas.spec.ts`                               |
| SC-e04s05-P2-13 | Regras: "Uber Trip" mostra a regra que casa                                                        | 54     | P2    | S     | —        | `book-store.test.ts`                          |
| SC-e04s05-P3-14 | Referência: abrir e fechar uma divisão                                                             | 55     | P3    | S     | —        | `book-store.test.ts`                          |
| SC-e04s05-P2-15 | `/fechamento/` abre direto a tela cheia                                                            | 58     | P2    | E     | —        | `telas.spec.ts`                               |

### 2.6 e04s06 — E2E real: escritas e falhas (UAT 31–33, 37, 41, 46, 62–63)

Só aqui o teste passa por tela → API → SQLite → recarregar → tela. É o que prova
que o dado **ficou**.

| Scenario ID     | Comportamento                                                                                                                  | UAT | Risco | Nível | Hoje | Alvo                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ | --- | ----- | ----- | ---- | ---------------------------------------------------- |
| SC-e04s06-P0-01 | Reclassificar entrada na gaveta → mensagem "Classificado como…" → recarregar → continua                                        | 37  | P0    | E     | —    | `escrita.spec.ts`                                    |
| SC-e04s06-P0-02 | Editar o gasto do mês de uma assinatura → recarregar → continua                                                                | 41  | P0    | E     | —    | `escrita.spec.ts`                                    |
| SC-e04s06-P1-03 | Adicionar pessoa "UAT-{timestamp}" → aparece sem recarregar → recarregar → continua                                            | 46  | P1    | E     | —    | `escrita.spec.ts`                                    |
| SC-e04s06-P0-04 | Reclassificar compra pelo chip → recarregar → **continua**                                                                     | 31  | P0    | E     | ✗    | `escrita.spec.ts` (hoje só muda a memória)           |
| SC-e04s06-P0-05 | Classificar em lote → recarregar → continua; Desfazer volta as duas                                                            | 32  | P0    | E + S | ✗    | `escrita.spec.ts`; Desfazer em S                     |
| SC-e04s06-P1-06 | "Isto é empréstimo / ajuda / racha" abre um formulário visível                                                                 | 33  | P1    | E     | ✗    | `escrita.spec.ts`                                    |
| SC-e04s06-P2-07 | "Criar regra" e "Extraordinária" sobrevivem a recarregar                                                                       | 33  | P2    | E     | ✗    | `escrita.spec.ts`                                    |
| SC-e04s06-P1-08 | API fora (`page.route('/api/**', abort)`) → nenhuma tela presa em "Carregando…"; "Tentar de novo" recupera quando a rota volta | 62  | P1    | E     | —    | `falhas.spec.ts`                                     |
| SC-e04s06-P1-09 | Escrita com resposta 500 → toast de erro, modal aberto, nome preservado                                                        | 63  | P1    | E     | —    | `falhas.spec.ts` (`page.route('/api/escrita', 500)`) |

### 2.7 e04s07 — Celular e produção (UAT 64–65)

| Scenario ID     | Comportamento                                                                             | UAT | Risco | Nível | Alvo                                                          |
| --------------- | ----------------------------------------------------------------------------------------- | --- | ----- | ----- | ------------------------------------------------------------- |
| SC-e04s07-P3-01 | Em 390×844: `document.documentElement.scrollWidth <= innerWidth` em Hoje, Compras e Devem | 64  | P3    | E     | `mobile.spec.ts` (projeto Playwright com viewport de celular) |
| SC-e04s07-P1-02 | Produção: `/up` 200, `/api/me` sem token → 401 (já é passo de CI do deploy?)              | 65  | P1    | E     | `scripts/health.sh` (só leitura, depois do deploy)            |

### 2.8 Ficam manuais

| UAT | Por quê                                                                                       |
| --- | --------------------------------------------------------------------------------------------- |
| 16  | "Legível nos dois temas" é julgamento visual. O teste automático só confere que o tema troca. |
| 18  | A animação da contagem (menos de 1 s) e a marca preta na barra.                               |
| 24  | "Larguras proporcionais" no diagrama.                                                         |
| 48  | Posição dos pinos no mapa.                                                                    |
| 64  | "Valores não se sobrepõem" no celular (o automático só pega a rolagem para o lado).           |
| 65  | Login real do Cloudflare Access e números de produção. Não se automatiza login de terceiros.  |

O UAT manual encolhe de 65 para esses ~6 itens, mais uma passada visual rápida
por tela depois de mudanças grandes de layout.

### 2.9 Testes que devem falhar hoje (`✗`)

Os cenários descrevem o comportamento **prometido** pelo UAT e pela auditoria de
máquinas de estado, mesmo quando o código atual faz outra coisa. Regra (decisão de
2026-11-30, substitui a ideia de `it.fails`):

- Entram como testes normais e **ficam vermelhos** até o defeito ser corrigido.
  Nada de `it.fails` / `test.fail()`: o vermelho é a lista de trabalho.
- Não corrigir esses bugs dentro do e04: cada um vira um `fix-bug` próprio, e o
  teste correspondente é o critério de pronto.
- Consequência: `npm test` e `npm run test:e2e:real` falham até os consertos. O
  CI (`test-build-release.yml`) só roda `npm test`, então fica vermelho também.
  §8 lista o que falha hoje.

Achados novos desta análise (ainda não estão no anexo do UAT):

- **UAT 10:** `base` (Caixa/Competência) só muda o rótulo. Nenhum cálculo lê
  `s.base` (`book.svelte.ts:1711-1714`).
- **UAT 11:** na rota `mes`, `chavesAtivas()` usa `state.mes` e ignora o período
  do contexto (`book.svelte.ts:349-351`).

## 3. Fixtures e isolamento

### Dados

- **`tests/fixtures/seed.ts`**: tira o `SEED` de dentro de `server.test.ts` e o
  transforma em cenários com nome, montados por funções:
  - `base`: referências (blocos, COICOP, contas, categorias), as 6 pessoas, 3 meses
    de lançamentos (incluindo um parcelado, uma assinatura, uma compra sem
    categoria e um extraordinário), uma viagem com compra vinculada, um vínculo
    com amortização parcial, duas assinaturas de IA, uma importação e uma regra
    "Uber".
  - `vazio`: só referências (para os estados vazios).
  - `virada-de-ano`: ledger com mês atual = janeiro (UAT 8, 56).
  - Funções pequenas: `lancamento({...})`, `compra({...})`, `vinculo({...})`,
    com valores padrão e `id` determinístico.
  - **Nenhum dado real.** Valores e nomes inventados; as pessoas usam os rótulos
    de `catalog.ts`, que já estão no repositório.
- **`tests/fixtures/ledger-factory.ts`**: monta o `Ledger` em memória a partir do
  mesmo cenário (para U/S), de modo que U, S, A e E vejam **os mesmos números**.
  SC-e04s01-P0-02 garante isso.

### Banco

- **A:** um SQLite em `mkdtemp` por arquivo de teste (como hoje).
- **E:** `globalSetup` do Playwright cria `test-results/caixa-e2e.db` com o cenário
  `base` e sobe `CAIXA_DB=… LOCAL_DEV=true PORT=4174 node server/index.mjs` sobre o
  `build/` de **produção** (sem `VITE_AUTH_MODE`). É o mesmo caminho de
  `/api/me` → `fetchLedger` que roda no Oracle.
- Escritas (2.6): rodam num projeto separado, `real-escrita`, com
  `fullyParallel: false` e um banco próprio. Cada teste usa ids únicos
  (`UAT-${Date.now()}`) e confere o que criou, sem depender da ordem.

### Rede

- Falhas (UAT 62–63): `page.route()` do Playwright (abortar ou responder 500). Não
  precisa de MSW.
- O projeto `mock` atual (`journey.spec.ts`) continua como teste do protótipo, mas
  não conta como cobertura do UAT.

### Store (nível S)

- **`tests/book-store.test.ts`**: `new Book()` por teste (não o singleton `book`),
  `setState({ ledger, real: true, route })`, asserções em `view()`.
  `vi.useFakeTimers()` + `vi.setSystemTime()` para hora e data.
- Se `Book` depender de `goto`/`window` no construtor, usar `vi.mock('$app/navigation')`.
  Não mudar código de produção só para testar, exceto extrair funções puras
  (como `payloadEdicaoAi()` em SC-e04s02-P0-02).

### O que aposentar

Os testes que só leem o código-fonte (`ui-routing`, `ui-taxonomy`,
`ui-views-hygiene`) são substituídos aos poucos: cada `toContain` sai quando o
cenário S ou E equivalente estiver verde. Ficam só as regras de higiene que são
de fato regras de código (ex.: "nada de `Intl.NumberFormat` fora de `money.ts`").

## 4. NFR

| Tipo           | Requisito                                                                            | Verificação                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Privacidade    | Nenhum valor monetário legível com o modo privacidade ligado                         | SC-e04s04-P0-06 (`npx playwright test --project=real header.spec.ts`)                                                     |
| Privacidade    | Logs sem valores, lojas, e-mails nem query string (CLAUDE.md)                        | Teste A novo: captura o `log` de `createApp` durante leitura e escrita e confere que só tem `event,method,path,status,ms` |
| Segurança      | Toda rota `/api` sem identidade → 401                                                | Já em `server.test.ts` ("a API recusa…"); estender a `/api/escrita`                                                       |
| Desempenho     | `GET /api/leitura/bootstrap` < 300 ms com o cenário `base` ×50 (≈ 5 mil lançamentos) | Teste A com `performance.now()` e limite generoso; roda local, não bloqueia o CI no começo                                |
| Desempenho     | Hoje interativo < 2 s no e2e real                                                    | `expect(page.getByText(/Custo de vida/)).toBeVisible({ timeout: 2000 })` em SC-e04s04-P1-01                               |
| Tempo de suíte | `npm test` < 15 s; `npm run test:e2e` < 2 min                                        | Medido no CI (`test-build-release.yml`)                                                                                   |

## 5. Fora do escopo

- Corrigir os bugs marcados com ✗. Cada um vira `fix-bug`.
- Teste de componente com `@testing-library/svelte`. O nível S cobre a lógica, e o
  E cobre o DOM; um terceiro nível seria custo sem ganho claro agora.
- Testes visuais por screenshot.
- Login real do Cloudflare Access e Tinyauth (`TRUST_PROXY_USER`). O verificador
  já tem teste A; o fluxo de navegador é de terceiros.
- Litestream e backup.
- A ferramenta Python de importação (`livrocaixa import`).

## 6. Ordem sugerida das histórias

1. **e04s01** fixtures e harness: tudo depende disso.
2. **e04s03** store: o maior ganho por minuto (30+ cenários em ms) e já pega 5 bugs.
3. **e04s02** API: pequeno, fecha os riscos P0 de escrita.
4. **e04s06** escritas e2e: os P0 que só o caminho completo prova.
5. **e04s04** e **e04s05**: casca e telas.
6. **e04s07**: celular e produção.

Total: **70 cenários** (3 de harness + 67 ligados ao UAT), sendo 16 P0, 27 P1, 23
P2 e 4 P3; 13 devem falhar hoje.

## 7. Revisão: máquinas de estado (docs/STATE_MACHINES.md)

A auditoria de 2026-11-30 (issues #13–#17, já em `origin/main` via #12 e #18)
mostrou que os defeitos mais caros do repositório estavam nas **transições**, e não
nas telas: uma fase de boot sem saída, recarga que apaga o livro, escrita que não
muda nada e diz "ok", status que nunca muda. O plano das seções 2.1–2.7 testava
telas e números. Esta seção acrescenta o que faltava: **uma história por máquina**,
com o tipo de teste que a auditoria mostrou que funciona (modelo exaustivo,
propriedade, oráculo diferencial).

Já cobertos no upstream (não duplicar): `tests/boot-machine.test.ts` (SM-BOOT,
todas as sequências até 6), `tests/ledger-load-machine.test.ts` (SM-LEDGER F3/F4,
duplo clique em pessoa) e `describe('logout')` em `tests/server.test.ts`
(SM-AUTH-EDGE, oráculo por modo de borda).

| Máquina      | Defeito | Cenário novo                                                                                   | Nível | Arquivo                         |
| ------------ | ------- | ---------------------------------------------------------------------------------------------- | ----- | ------------------------------- |
| SM-BOOT      | F1      | SC-e04s11-P0-01 `/api/me` falha 1× → `/login` → Hoje com o livro real                          | E     | `tests/e2e/real/shell.spec.ts`  |
| SM-BOOT      | F2      | SC-e04s11-P0-02 entrar por `/login/` com sessão → livro real, nunca o exemplo                  | E     | `shell.spec.ts`                 |
| SM-BOOT      | —       | SC-e04s11-P1-03 `/api/me` sempre fora → `/login`, sem spinner eterno                           | E     | `shell.spec.ts`                 |
| SM-LEDGER    | F9      | SC-e04s10-P1-01 em erro de carga, nenhum texto do protótipo                                    | S     | `tests/book-store.test.ts`      |
| SM-LEDGER    | §4.3    | SC-e04s10-P2-02 metamórfico: livros diferentes → manchetes diferentes                          | S     | `book-store.test.ts`            |
| SM-LEDGER    | F3      | SC-e04s10-P1-06 escrita ok + recarga falha → livro mantido (store)                             | S     | `book-store.test.ts`            |
| SM-LEDGER    | F3      | SC-e04s10-P1-09 o mesmo, no navegador                                                          | E     | `tests/e2e/real/falhas.spec.ts` |
| SM-LEDGER    | F9      | SC-e04s06-P1-08b leitura fora do ar nunca mostra o exemplo                                     | E     | `falhas.spec.ts`                |
| SM-WRITE     | F7      | SC-e04s12-P1-01 duplo clique em "Colocar no mapa" → 1 escrita                                  | E     | `escrita.spec.ts`               |
| SM-WRITE     | §5      | SC-e04s12-P1-02 duplo clique em "Salvar Alterações" (IA) → 1 escrita                           | E     | `escrita.spec.ts`               |
| SM-WRITE     | §5      | SC-e04s12-P1-03 duas trocas rápidas de tipo de entrada → 2 escritas, nenhuma perdida           | E     | `escrita.spec.ts`               |
| SM-VINCULO   | F6      | SC-e04s08-P0-01 propriedade: todo (status, `quitar_vinculo`) cai na tabela; quitado absorvente | A     | `tests/uat-api.test.ts`         |
| SM-VINCULO   | F6      | SC-e04s08-P0-02 quitar duas vezes → mesma resposta (idempotente)                               | A     | `uat-api.test.ts`               |
| SM-VINCULO   | F5/F6   | SC-e04s08-P1-03 quitar id inexistente → 404                                                    | A     | `uat-api.test.ts`               |
| SM-VINCULO   | F6      | SC-e04s08-P1-04 quitado entra em `total_pago` ("Já voltou")                                    | A     | `uat-api.test.ts`               |
| SM-VINCULO   | F6      | SC-e04s08-P1-05 `CHECK (status IN ('aberto','quitado'))` no banco                              | A     | `uat-api.test.ts`               |
| SM-VINCULO   | F6      | SC-e04s08-P1-06 botão de quitar em Devem, e "Já voltou" sobe                                   | E     | `escrita.spec.ts`               |
| SM-AUTH-EDGE | F10     | SC-e04s09-P2-01 `/api/me` devolve o modo da borda (uma fonte só)                               | A     | `uat-api.test.ts`               |
| SM-AUTH-EDGE | F10     | SC-e04s09-P2-05 `/login/` não fala de "Cloudflare Access" fixo                                 | E     | `header.spec.ts`                |
| SM-CLOSE     | F8      | SC-e04s10-P2-03 livro chega no meio do fechamento → nenhum passo vazio                         | S     | `book-store.test.ts`            |
| SM-OVERLAY   | F11     | SC-e04s10-P2-04 propriedade: todo par de aberturas → no máximo 1 sobreposição                  | S     | `book-store.test.ts`            |
| SM-OVERLAY   | F11     | SC-e04s10-P2-07 Esc fecha o modal "Adicionar pessoa"                                           | E     | `header.spec.ts`                |
| SM-OVERLAY   | F11     | SC-e04s10-P2-08 ⌘K com modal aberto não empilha                                                | E     | `header.spec.ts`                |
| SM-TOAST     | F12     | SC-e04s10-P3-05 Desfazer depois do toast sumir não quebra                                      | S     | `book-store.test.ts`            |

Histórias novas: **e04s08** SM-VINCULO, **e04s09** SM-AUTH-EDGE + NFR,
**e04s10** SM-LEDGER/CLOSE/OVERLAY/TOAST na tela, **e04s11** SM-BOOT no navegador,
**e04s12** SM-WRITE nas telas fora do `Book`.

Achados novos durante a implementação (ainda sem issue):

- Painel da compra mostra "Nota do e-mail … nota fiscal anexa (PDF)" fixo do
  protótipo e a conta errada (SC-e04s05-P1-05).
- Compras mostra os botões de depuração "Estado: normal / carregando / vazio /
  erro" com o livro real, e "Sem dados nesse período" só aparece pelo botão
  "vazio", não quando o período está vazio (SC-e04s05-P2-06).
- O seletor de categoria do painel oferece as categorias do protótipo (`MOCK_CATS`),
  não as do livro (SC-e04s06-P0-04b).
- "Classificar como…" em lote não faz nada com o livro real: `bulkCat` converte os
  ids `c1`, `c2` com `Number()` (SC-e04s06-P0-05).
- "Cortar X% de Restaurantes" usa R$ 2.400 fixos do protótipo (SC-e04s03-P2-18).
- Filtros "Assinaturas" e "Extraordinárias" sempre vazios com o livro real
  (`sub: false`, `extra: false` em `tableRows`) (SC-e04s03-P1-16).
- Privacidade não borra "+ R$ … extraordinário" em Hoje nem "Casa R$ … · Pessoal
  R$ …" em Mês (SC-e04s04-P0-06).
- Botões de privacidade e tema sem nome acessível (SC-e04s04-P2-10).

## 8. Implementação (2026-11-30)

| Suíte                                       | Comando                 | Passa | Falha |
| ------------------------------------------- | ----------------------- | ----- | ----- |
| Vitest (unidade, store, API)                | `npm test`              | 135   | 26    |
| Playwright real (leitura, escrita, celular) | `npm run test:e2e:real` | 36    | 23    |
| Playwright mock (protótipo, antigo)         | `npm run test:e2e`      | 1     | 0     |

Toda falha restante é defeito do app, conferida uma a uma; as falhas por seletor
ou dado de teste errado foram corrigidas no teste. Arquivos:

- `tests/fixtures/seed.ts`, `tests/fixtures/server.ts`, `tests/fixtures/seed.test.ts`
- `tests/uat-api.test.ts`, `tests/book-store.test.ts`
- `tests/e2e/real/{serve,helpers}.ts`, `tests/e2e/real/*.spec.ts`
- `playwright.real.config.ts`; `vite.config.ts` aceita `CAIXA_BUILD_DIR`;
  `npm run test:e2e:real` gera `build-e2e/` e roda o projeto real.

Cenários do §2 não implementados nesta rodada: SC-e04s07-P1-02 (produção, fica no
`scripts/health.sh`) e a aposentadoria dos testes que leem código-fonte (§3, "O
que aposentar"), que espera os consertos.
