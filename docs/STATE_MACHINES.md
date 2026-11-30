# State machines: audit, defects, and testing impact

Audit date: 2026-11-30. Baseline commit: `66128a9`. All claims point to files, lines, or
commits. "Fixed" means fixed on branch `danielvm-git/state-machine-audit` with a regression
test. Issues: #13 (SM-BOOT), #14 (SM-LEDGER), #15 (SM-WRITE), #16 (SM-VINCULO), #17 (low). Keep this file current when a machine changes: update the table, the diagram, and the
finding status.

## 1. Executive summary

The app has **one** explicit state machine (`SM-BOOT`, new in this change). Everything
else is implicit: boolean flags and nullable fields in `Book.state`
(`src/lib/livro/book.svelte.ts:98-157`), an `onMount` with early returns in
`src/routes/+layout.svelte`, and a `status` column with no writer (`fato_vinculo.status`).

### Top 5 risks

| #   | Risk                                                                                                                                                                                   | Machine    | Severity | Status                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- | --------------------- |
| 1   | One failed `/api/me` at start-up leaves the app on "Carregando…" forever, even after the session is found. Reproduced on the production build.                                         | SM-BOOT    | High     | Fixed (F1)            |
| 2   | Opening `/login/` with a valid session lands on `/hoje/` with the **fictional sample household** ("Rafael Andrade") instead of the real ledger. Reproduced on the production build.    | SM-BOOT    | High     | Fixed (F2)            |
| 3   | `fato_vinculo.status` can never become `quitado` from the app, but the "Já voltou" and "Taxa de retorno" KPIs read only `quitado`. Every loan stays open forever.                      | SM-VINCULO | High     | **Open** (needs a UI) |
| 4   | A failed ledger reload after a successful write drops the loaded ledger. The whole app falls back to sample data. Concurrent reloads are last-response-wins, not last-request-wins.    | SM-LEDGER  | Medium   | Fixed (F3, F4)        |
| 5   | Writes that change nothing report success: reclassify to an unknown category or a non-receita row; update an unknown AI provider. The UI says "Classificado como …" and nothing moved. | SM-WRITE   | Medium   | Fixed (F5)            |

### Top 3 "we should have had this test" stories

1. **The fix that created a dead end** (`3f6c0b8`, 2026-11-23). The fix for "ledger
   loads before the session" added a `pronta` gate and a `return` before `pronta = true`.
   That created a phase you can enter (`needs-login`) and never leave. It was latent for 7
   days. A 30-line model-based test over every navigation sequence of length ≤ 6 finds it
   in under 50 ms (`tests/boot-machine.test.ts`, which also runs the old logic and gets
   the counterexample).
2. **The logout that went to the landing page** (`db7ab70` → `66128a9`, about 20 h).
   The server learned a new auth mode (Tinyauth). The client still hard-coded the Cloudflare
   Access logout path. The auth mode is the same state, decided in two places. A
   differential oracle ("for every auth mode, `GET /logout` must not serve the SPA") fails
   on the first run.
3. **Four fixes in 80 minutes for "which data does the user see"** (`75c4a92`,
   `3f6c0b8`, `3f1dda0`, `46eff6d`, `db0c8f4`, 2026-11-23 15:11–16:27). Every commit
   adjusted the same implicit tri-state `sample / real / error` by hand. One invariant
   ("with a session and a loaded ledger, no sample literal is rendered") would have pinned
   it the first time.

## 2. State machine catalog

### SM-BOOT: entering the app (explicit since this change)

- **Where:** `src/lib/auth/boot.ts` (table + driver), `src/routes/+layout.svelte`
  (wiring), `src/routes/login/+page.svelte` (the login page checks the session on its own).
- **Encoding before:** `let pronta = $state(false)` + `onMount` that ran once, with an
  early `return` on the `goto('/login/')` branch (`+layout.svelte` at `66128a9`, lines
  18-47). The phase was implicit in "did `onMount` reach the end?".
- **Encoding now:** `BootPhase` union + pure `nextPhase(phase, event)` + `createBoot()`
  driver. The layout calls `enterApp()` from an `$effect` on **every** entry into an app
  route, not only on mount.

| From              | Event           | To               | Trigger                              |
| ----------------- | --------------- | ---------------- | ------------------------------------ |
| `idle`            | `enter-app`     | `checking`       | first app route (`$effect`)          |
| `needs-login`     | `enter-app`     | `checking`       | back from `/login/` with session     |
| `checking`        | `session ok`    | `loading-ledger` | `resolveSession()` true              |
| `checking`        | `session fail`  | `needs-login`    | `resolveSession()` false → `/login/` |
| `loading-ledger`  | `ledger-loaded` | `ready`          | `book.loadLedger()` settled          |
| `ready`           | any             | `ready`          | absorbing                            |
| any other pairing | —               | unchanged        | ignored                              |

Invariants (checked by `tests/boot-machine.test.ts` over all 5 460 sequences):
`onReady` runs at most once; the ledger is never loaded without a session; a sequence
that ends on an app route with a valid session shows the **real** ledger.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> checking: enter-app
    checking --> loading_ledger: session ok
    checking --> needs_login: session fail / goto /login
    needs_login --> checking: enter-app (login found session)
    loading_ledger --> ready: ledger-loaded
    ready --> ready: any
```

Before the fix, `needs_login` had no outgoing edge (finding F1). The `/login/` start
skipped `checking` and went `idle → ready` without a ledger (F2).

### SM-LEDGER: what data the screen shows

- **Where:** `Book.loadLedger` / `reloadLedger` (`book.svelte.ts:292-345` now), read by
  every view through `s.ledger ? real : MOCK_*`.
- **Encoding:** three fields: `ledger` (nullable), `ledgerError` (bool), `real` (bool).
  `sample = !ledger && !ledgerError` (`book.svelte.ts`, `renderVals`). `real` is set to
  `true` on every attempt, so `real && !ledger` is reachable and means "error". The same
  fact lives in three places (duplicate source of truth, F9).
- **Implied states:** `sample` (no attempt), `loading` (not modeled: the boot gate covers
  the first load only), `real(L)`, `error`, `stale(L)` (reload failed, keep `L`; new).

| From      | Event                    | To                             |
| --------- | ------------------------ | ------------------------------ |
| `sample`  | load ok(L)               | `real(L)`                      |
| `sample`  | load fail                | `error`                        |
| `real(L)` | reload ok(L′)            | `real(L′)`                     |
| `real(L)` | reload fail              | `real(L)` (was: `error`, F3)   |
| any       | response of a stale load | unchanged (was: overwrote, F4) |
| `error`   | reload ok(L)             | `real(L)`                      |

```mermaid
stateDiagram-v2
    [*] --> sample
    sample --> real: load ok
    sample --> error: load fail
    real --> real: reload ok / reload fail (keep L)
    error --> real: reload ok
    error --> error: reload fail
    note right of real: only the newest request may write (_cargaLivro)
```

### SM-WRITE: a write from the UI

- **Where:** `Book.gravar` (new) used by `gravarPessoa`, `gravarVinculo`, `gravarLugar`;
  `EntradaInspectorDrawer.handleReclassificar` (`salvandoId`);
  `AiSubscriptionsView` (`saving`); server `server/escrita.mjs`.
- **States:** `idle → saving → (ok + reload) | failed → idle`. The server side has an
  implicit `applied / no-op` outcome that was hidden behind `200`.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> saving: click save
    saving --> saving: click save again (ignored, was: second write)
    saving --> reloading: 200
    saving --> failed: 4xx/5xx (404 now = nothing changed)
    reloading --> idle: toast ok
    failed --> idle: toast error
```

### SM-VINCULO: loan / help lifecycle (DB)

- **Where:** `db/schema.sql:267-287` (`fato_vinculo.status TEXT DEFAULT 'aberto'`, no
  `CHECK`), writer `server/escrita.mjs` `criar_vinculo` (insert only), readers
  `server/leitura.mjs:223-233` and `src/lib/livro/ledger.ts:808`.
- **States:** `aberto` (only state any code writes), `quitado` (read, never written).
  Implied: partially paid (`total_pago` exists in the read model, but it is computed
  from `status` only).

```mermaid
stateDiagram-v2
    [*] --> aberto: criar_vinculo
    aberto --> quitado: NO WRITER (F6)
    quitado --> [*]
```

### SM-AUTH-EDGE: who logs the user in and out

- **Where:** server `server/index.mjs` (`LOCAL_DEV` / `TRUST_PROXY_USER` / Access),
  `server/logout.mjs`; client `src/lib/auth/api.ts` (`VITE_AUTH_MODE` at build time).
- **States:** `access`, `proxy` (Tinyauth), `local`, `mock`. Server mode is chosen at
  run time from env, client mode at build time: two sources of truth for one state.
  `66128a9` moved the logout decision to the server (`GET /logout`). The login page text
  still says "Cloudflare Access" (`src/routes/login/+page.svelte:87`), F10.

### SM-CLOSE: year-end close wizard

- **Where:** `closeStep` (`-1` closed, `0..5` steps, `6` done) in `book.svelte.ts`;
  `+layout.svelte` opens it on `/fechamento`; views in `LivroApp.svelte:902-1010`.
- **Transitions:** `openClose` → 0, `closeNext` → +1, `closePrev` → max(0, −1),
  `closeX` → −1. Steps 1–5 render only in sample mode (`v.sample && v.cs.sN`).
- **Defect:** if the ledger arrives while the wizard is on step 1–5 (sample mode),
  the overlay shows an empty body. The header "Sair do fechamento" still exits, so it is
  not a dead end (F8).

### SM-OVERLAY and SM-TOAST

- Overlays are independent flags: `cmd`, `panel`, `picker`, `modalAm`, `modalLm`,
  `closeStep >= 0`, `wzStep >= 0`. All of them can be on at once. `Escape` closes only
  `cmd`, `picker`, `panel` (`book.svelte.ts` `mountKeys`) (F11).
- Toast: `toast(m, u)` + one 5 s timer (`book.svelte.ts` `toast`). `undo` calls
  `s.toast.u()` without a null check; the button only exists while a toast is shown, so
  the window is a click in the same frame as the timer (F12).

## 3. Findings, ranked

Severity is impact on the user's money view. Likelihood is how often a real user path
hits it.

| ID  | Machine    | Kind                                    | Severity | Likelihood | Evidence                                                                                                                                          | Status                             |
| --- | ---------- | --------------------------------------- | -------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| F1  | SM-BOOT    | Non-terminal dead end                   | High     | Medium     | `+layout.svelte@66128a9:29-33` `return` before `pronta = true`; `onMount` never re-runs. Repro: `/api/me` 401 once → `/hoje/` shows "Carregando…" | Fixed, `boot-machine.test` (#13)   |
| F2  | SM-BOOT    | Race (child `onMount` before parent)    | High     | Medium     | Layout `onMount` runs while `/login` still awaits `/api/me`; sees no session, sets `pronta`, never loads. Repro: open `/login/` signed in         | Fixed, `boot-machine.test` (#13)   |
| F6  | SM-VINCULO | Missing transition, "never" leaves      | High     | Certain    | No `UPDATE fato_vinculo SET status` anywhere (`grep`); readers branch on `'quitado'`                                                              | **Open**, issue (#16)              |
| F3  | SM-LEDGER  | Contradictory state (`real` + no data)  | Medium   | Low        | `loadLedger` catch set `ledger: null` on every failure, including reloads after a write                                                           | Fixed, `ledger-load-machine` (#14) |
| F4  | SM-LEDGER  | Racing transitions                      | Medium   | Low        | Two `reloadLedger()` calls; responses applied in arrival order. The property test found order `0,1,3,2`                                           | Fixed, `ledger-load-machine` (#14) |
| F5  | SM-WRITE   | Missing failure state (no-op = success) | Medium   | Medium     | `reclassificar_entrada` returned `{ok:true,count:0}`; old test asserted it (`tests/server.test.ts`). Same for `atualizar_ai_subscription`         | Fixed, `server.test` (#15)         |
| F7  | SM-WRITE   | Non-idempotent transition               | Medium   | Medium     | `saveNovaPessoa` id = `'p-' + Date.now()` per click, no in-flight guard → double click = 2 people. `criar_vinculo` retry with same id → 500       | Fixed, both tests (#15)            |
| F8  | SM-CLOSE   | Unreachable/empty states after switch   | Low      | Low        | Steps 1–5 gated on `v.sample`                                                                                                                     | Open (#17)                         |
| F9  | SM-LEDGER  | Duplicate source of truth               | Low      | —          | `ledger`, `ledgerError`, `real` + derived `sample`                                                                                                | Open (refactor step 2) (#17)       |
| F10 | SM-AUTH    | Duplicate source of truth               | Low      | —          | Client build-time `VITE_AUTH_MODE` vs server env; stale "Cloudflare Access" copy on `/login/`                                                     | Open (#17)                         |
| F11 | SM-OVERLAY | Contradictory states allowed            | Low      | Low        | Seven independent overlay flags                                                                                                                   | Open (#17)                         |
| F12 | SM-TOAST   | Race, very narrow                       | Low      | Very low   | `undo` reads `s.toast.u` without a null check                                                                                                     | Open (#17)                         |

Non-terminal states and how an entity leaves them:

| Machine    | State            | Exit                                                              |
| ---------- | ---------------- | ----------------------------------------------------------------- |
| SM-BOOT    | `checking`       | `/api/me` settles (browser fetch timeout)                         |
| SM-BOOT    | `needs-login`    | user action: `/login/` finds a session (was **never**, F1)        |
| SM-BOOT    | `loading-ledger` | `fetchLedger` settles; failure still reaches `ready` with `error` |
| SM-LEDGER  | `error`          | manual: next write or reload                                      |
| SM-WRITE   | `saving`         | request settles (`finally`)                                       |
| SM-VINCULO | `aberto`         | **never** from the app (F6, critical by the audit rule)           |
| SM-CLOSE   | steps 0–5        | manual: "Sair do fechamento"                                      |

## 4. Git-history case studies

The repository is 8 days old (46 commits). These are the real defects in it that a
state-machine test would have stopped.

### 4.1 Boot dead end hidden inside a fix (F1)

- **Bug:** `3f6c0b8` (2026-11-23 15:24 −03, "load the ledger after the session jwt")
  added `pronta` and `await goto('/login/'); return;` before `pronta = true`. The layout
  `onMount` runs once, so the app never leaves "Carregando…" after a round trip to `/login/`.
  Lived 7 days, until this change. Nobody reported it because it needs one failed
  `/api/me` first. That happens on a deploy restart, a network blip, or a Tinyauth
  cookie refresh.
- **Technique:** MBT. Model: events `{app, login} × {session ok, fail}`. Exhaustive
  sequences ≤ 6. Liveness property: "ends on an app route with a session ⇒ shows the real
  ledger". Shortest counterexample: `[app/fail, login/ok]`.
- **Sketch** (the real test is `tests/boot-machine.test.ts`):

  ```ts
  for (const steps of sequences(6)) {
  	const w = await driver(steps);
  	const last = steps.at(-1)!;
  	if (last.sessionOk && w.where === 'app') expect(w.shown).toBe('real');
  }
  ```

- **Impact:** a user sees an infinite spinner on their own finance app. The fix was 1
  table + 1 effect.

### 4.2 Logout sent the user back to the landing page

- **Bug:** `db7ab70` (2026-11-29 15:32) added `TRUST_PROXY_USER`. The client still called
  `/cdn-cgi/access/logout` (from `10e9c22`). That path fell into `200.html`. Fixed in
  `66128a9` (2026-11-30 12:01), about 20 h. Production also needed a new env var.
- **Root cause:** SM-AUTH-EDGE state decided in two places (F10).
- **Technique:** differential oracle across auth modes. For every mode the server
  supports, `GET /logout` must answer a redirect away from the SPA, never `200 text/html`.

  ```ts
  for (const env of [
  	{},
  	{ TRUST_PROXY_USER: 'true', LOGOUT_URL: 'https://a/logout' },
  	{ LOCAL_DEV: 'true' }
  ])
  	expect(logoutUrl(env)).not.toBeNull();
  ```

  `tests/server.test.ts` → `describe('logout')` now has this.

### 4.3 The `sample / real / error` churn (F3, F9)

- **Bugs:** `75c4a92` (15:11) read the ledger → `3f6c0b8` (15:24) the ledger loaded
  before the session → `3f1dda0` (15:36) browser could not call Neon → `46eff6d`
  (15:51) → `db0c8f4` (16:27) "show the household ledger instead of the sample". Five
  commits in 76 minutes, all on which of three data sources the screen uses.
- **Technique:** PBT invariant over render values: for any ledger `L`, `renderVals()`
  contains no sample literal (`Rafael Andrade`, `rafael@casa.exemplo`). Metamorphic
  check: two different ledgers must give two different headlines.
- **Sketch:**

  ```ts
  const b = new Book();
  b.state.ledger = anyLedger();
  expect(JSON.stringify(b.view())).not.toMatch(/Rafael|casa\.exemplo/);
  ```

- **Status:** the reload path is now covered (`ledger-load-machine.test.ts`). The
  render-level invariant is step 2 of the refactor (section 5).

### 4.4 Out-of-order reload (F4)

- **Bug:** present since `8b4c5b4` (2026-11-23 17:08). Never reported; found by the
  property test in this audit.
- **Technique:** PBT over all 24 arrival orders of 4 concurrent loads. Property: the
  final ledger is the answer to the **last request**. First failing order: `0,1,3,2`.

### 4.5 Reclassify said "done" and did nothing (F5)

- **Bug:** `10e9c22` (2026-11-27). The test written with it asserted the wrong
  behaviour (`expect(no).toEqual({ ok: true, count: 0 })`).
- **Technique:** test oracle on the write contract: "200 ⇒ at least one row changed"
  plus an idempotence property ("the same request twice gives the same answer").

### 4.6 Double save creates two people (F7)

- **Bug:** `8b4c5b4` (2026-11-23). `id: 'p-' + Date.now()` per click, no guard.
- **Technique:** MBT on SM-WRITE. Event sequence `click, click, resolve` must issue one
  write. Test: `ledger-load-machine.test.ts` → "duplo clique".

## 5. Refactor order

1. **SM-BOOT** (done here): union + pure table + driver.
   - Next test: run the boot model against the real `+layout.svelte` in Playwright with
     a server whose `/api/me` fails on a schedule. The reproduction script from this
     audit did exactly that.
2. **SM-LEDGER**: replace `ledger / ledgerError / real` with one discriminated union
   `{kind:'sample'} | {kind:'real', ledger} | {kind:'error', last?: ledger}`. Derive
   `sample`, `real`, `ledgerError` from it in `renderVals`.
   - First test: the render invariant of 4.3 for every `kind`.
3. **SM-VINCULO**: add `CHECK (status IN ('aberto','quitado'))`, an op
   `quitar_vinculo` (`aberto → quitado` only; repeating it is a no-op), and a button in
   `DevemView`. Optional `quitado_em` column.
   - First test: a transition-table property: for every `(status, op)` pair the result is
     in the table, and `quitado` is absorbing.
4. **SM-WRITE**: one `useWrite()` helper (in-flight guard + `idle/saving/failed`) for
   `Book.gravar`, `EntradaInspectorDrawer`, `AiSubscriptionsView`. Client-generated ids
   for every create, so retries are idempotent end to end.
   - First test: `click × n` → one request, for every view.
5. **SM-OVERLAY**: one `overlay: null | {kind:'cmd'} | {kind:'panel', id} | …` field.
   `Escape` always clears it.
   - First test: for any sequence of open/close events, at most one overlay is open.
6. **SM-AUTH-EDGE**: one runtime source. `/api/me` returns the auth mode, and the login
   page text comes from it.

No workflow engine or XState is needed: every machine is small and in-process. A union
type, a pure `next(state, event)` function, and exhaustive or property tests are enough.
