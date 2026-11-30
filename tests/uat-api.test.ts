// Nível A do plano e04 (specs/tech-architecture/e04-TEST_PLAN_LATEST.md):
// servidor real (server/app.mjs) + SQLite semeado (tests/fixtures/seed.ts).
// Testes que descrevem comportamento ainda não implementado ficam vermelhos de propósito.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resumoDevem } from '../src/lib/livro/ledger';
import { startServer, USER, type TestServer } from './fixtures/server';

let srv: TestServer;

beforeAll(async () => {
	srv = await startServer('base');
});
afterAll(() => srv?.close());

type Sub = {
	provider_key: string;
	balance_usd: number;
	month_spent_usd: number;
	renewal_date: string | null;
};
type Entrada = { tipo_id: string; nov: number; total: number };
type Vinculo = {
	id: string;
	status: string;
	total_pago: number;
	saldo_devedor: number;
	valor_original: number;
};

const sub = async (key: string) =>
	(await srv.data<Sub[]>('/api/leitura/ai_subscriptions')).find((s) => s.provider_key === key)!;

describe('e04s02 — API e escrita', () => {
	it('SC-e04s02-P0-01 atualizar_ai_subscription só com a data não mexe no saldo nem no gasto (UAT 42)', async () => {
		const antes = await sub('prov-b');
		const res = await srv.post({
			op: 'atualizar_ai_subscription',
			provider_key: 'prov-b',
			renewal_date: '2027-01-15'
		});
		expect(res.status).toBe(200);
		const depois = await sub('prov-b');
		expect(depois.renewal_date).toBe('2027-01-15');
		expect(depois.balance_usd).toBe(antes.balance_usd);
		expect(depois.month_spent_usd).toBe(antes.month_spent_usd);
	});

	it('SC-e04s02-P0-03 atualizar_ai_subscription grava e a leitura devolve o valor novo (UAT 41)', async () => {
		const res = await srv.post({
			op: 'atualizar_ai_subscription',
			provider_key: 'prov-a',
			month_spent_usd: 33.5
		});
		expect(res.status).toBe(200);
		expect((await sub('prov-a')).month_spent_usd).toBe(33.5);
	});

	it('SC-e04s02-P0-04 reclassificar_entrada move o valor de "Outras entradas" para o tipo novo (UAT 37)', async () => {
		// A matriz agrupa por origem e tipo: soma todas as linhas do tipo.
		const nov = async (tipo: string) =>
			(await srv.data<Entrada[]>('/api/leitura/entradas/2026'))
				.filter((e) => e.tipo_id === tipo)
				.reduce((s, e) => s + e.nov, 0);
		const salarioAntes = await nov('4.1.001');
		expect(await nov('4.1.009')).toBe(250);
		const res = await srv.post({
			op: 'reclassificar_entrada',
			transacao_id: '21',
			conta_codigo: '4.1.001'
		});
		expect(res.status).toBe(200);
		expect(await nov('4.1.009')).toBe(0);
		expect(await nov('4.1.001')).toBe(salarioAntes + 250);
	});

	it('SC-e04s02-P1-05 upsert_pessoa recusa nome vazio ou só espaços (UAT 46)', async () => {
		for (const nome of ['', '   ', '\t']) {
			const res = await srv.post({ op: 'upsert_pessoa', id: 'p-vazio', nome });
			expect(res.status, JSON.stringify(nome)).toBe(400);
		}
		const pessoas = await srv.data<{ id: string }[]>('/api/leitura/pessoas');
		expect(pessoas.map((p) => p.id)).not.toContain('p-vazio');
	});

	it('SC-e04s02-P0-08 Devem: concedido − devolvido = saldo em aberto (UAT 50, 51)', async () => {
		const vinculos = await srv.data<Vinculo[]>('/api/leitura/vinculos');
		const r = resumoDevem(vinculos as never);
		expect(r.emprestado).toBe(2500);
		expect(r.voltou).toBe(500);
		expect(r.emprestado - r.voltou).toBe(r.aReceber);
		for (const v of vinculos) expect(v.total_pago + v.saldo_devedor).toBe(v.valor_original);
	});

	it('SC-e04s02-P1-09 Entradas: total do mês = soma das linhas do mês (UAT 35, 36)', async () => {
		const linhas = await srv.data<Entrada[]>('/api/leitura/entradas/2026');
		const totalNov = linhas.reduce((s, l) => s + l.nov, 0);
		const tx = await srv.data<{ valor: number }[]>('/api/leitura/entradas_transacoes/2026-11');
		expect(tx.reduce((s, t) => s + t.valor, 0)).toBeCloseTo(totalNov, 2);
	});
});

describe('e04s08 — SM-VINCULO (empréstimo / ajuda), F6', () => {
	// Tabela esperada (docs/STATE_MACHINES.md §5): aberto --quitar--> quitado; quitado é absorvente.
	const TABELA: Record<string, { status: number; depois: string }> = {
		aberto: { status: 200, depois: 'quitado' },
		quitado: { status: 200, depois: 'quitado' }
	};
	const status = async (id: string) =>
		(await srv.data<Vinculo[]>('/api/leitura/vinculos')).find((v) => v.id === id);

	beforeEach(async () => {
		srv.db.exec(`DELETE FROM fato_vinculo WHERE id LIKE 'sm-%'`);
	});

	it('SC-e04s08-P0-01 propriedade: para todo (status, quitar_vinculo) o resultado está na tabela', async () => {
		for (const [inicio, esperado] of Object.entries(TABELA)) {
			const id = `sm-${inicio}`;
			srv.db
				.prepare(
					`INSERT INTO fato_vinculo (id, tipo, de_pessoa_id, para_pessoa_id, valor_centavos, status)
					 VALUES (?, 'emprestimo', 'daniel', 'thiago', 10000, ?)`
				)
				.run(id, inicio);
			const res = await srv.post({ op: 'quitar_vinculo', id });
			expect(res.status, `quitar a partir de ${inicio}`).toBe(esperado.status);
			expect((await status(id))?.status).toBe(esperado.depois);
		}
	});

	it('SC-e04s08-P0-02 quitar duas vezes dá a mesma resposta (idempotente)', async () => {
		srv.db.exec(
			`INSERT INTO fato_vinculo (id, tipo, de_pessoa_id, para_pessoa_id, valor_centavos)
			 VALUES ('sm-idem', 'ajuda', 'daniel', 'lilian', 5000)`
		);
		const a = await srv.post({ op: 'quitar_vinculo', id: 'sm-idem' });
		const b = await srv.post({ op: 'quitar_vinculo', id: 'sm-idem' });
		expect([a.status, b.status]).toEqual([200, 200]);
		expect(await b.json()).toEqual(await a.json());
	});

	it('SC-e04s08-P1-03 quitar vínculo que não existe → 404 (nada mudou não é sucesso)', async () => {
		const res = await srv.post({ op: 'quitar_vinculo', id: 'sm-nao-existe' });
		expect(res.status).toBe(404);
	});

	it('SC-e04s08-P1-04 quitado aparece no "Já voltou" (total_pago) e sai do saldo', async () => {
		srv.db.exec(
			`INSERT INTO fato_vinculo (id, tipo, de_pessoa_id, para_pessoa_id, valor_centavos)
			 VALUES ('sm-kpi', 'emprestimo', 'daniel', 'thiago', 30000)`
		);
		await srv.post({ op: 'quitar_vinculo', id: 'sm-kpi' });
		const v = await status('sm-kpi');
		expect(v?.total_pago).toBe(300);
		expect(v?.saldo_devedor).toBe(0);
	});

	it('SC-e04s08-P1-05 o banco recusa status fora de (aberto, quitado)', () => {
		expect(() =>
			srv.db.exec(
				`INSERT INTO fato_vinculo (id, tipo, de_pessoa_id, para_pessoa_id, status)
				 VALUES ('sm-ruim', 'ajuda', 'daniel', 'lilian', 'talvez')`
			)
		).toThrow();
	});
});

describe('e04s09 — SM-AUTH-EDGE e NFR', () => {
	it('SC-e04s09-P2-01 /api/me diz qual borda de login está na frente (uma fonte só, F10)', async () => {
		const me = (await (await srv.get('/api/me')).json()) as { email: string; mode?: string };
		expect(me.email).toBe(USER);
		expect(['access', 'proxy', 'local']).toContain(me.mode);
	});

	it('SC-e04s09-P0-02 escrita sem identidade → 401 e nada grava', async () => {
		const res = await srv.post({ op: 'upsert_pessoa', id: 'intruso', nome: 'Intruso' }, false);
		expect(res.status).toBe(401);
		const pessoas = await srv.data<{ id: string }[]>('/api/leitura/pessoas');
		expect(pessoas.map((p) => p.id)).not.toContain('intruso');
	});

	it('SC-e04s09-P0-03 log só tem event/method/path/status/ms: sem valores, lojas, e-mails ou query', async () => {
		srv.logs.length = 0;
		await srv.get('/api/leitura/compra?segredo=abc');
		await srv.get('/api/leitura/mes/2026-11');
		await srv.post({ op: 'upsert_pessoa', id: 'p-log', nome: 'Pessoa Do Log' });
		await srv.post('{ruim');
		expect(srv.logs.length).toBeGreaterThan(0);
		const permitido = new Set(['event', 'method', 'path', 'status', 'ms', 'error', 'time']);
		for (const e of srv.logs) {
			for (const k of Object.keys(e)) expect(permitido, `campo ${k} no log`).toContain(k);
		}
		const texto = JSON.stringify(srv.logs);
		for (const proibido of [
			USER,
			'Pessoa Do Log',
			'segredo',
			'Mercado Exemplo',
			'2026-11',
			'450'
		]) {
			expect(texto, `"${proibido}" no log`).not.toContain(proibido);
		}
	});

	it('SC-e04s09-P2-04 bootstrap responde em < 300 ms com ~5 mil lançamentos', async () => {
		const big = await startServer('base');
		try {
			const ins = big.db.prepare(
				`INSERT INTO fato_lancamento (id, hash_dedup, data_caixa, data_competencia, valor_centavos,
				  conta_id, descricao_original, tipo, escopo, categoria_id)
				 VALUES (?, ?, ?, ?, ?, 'bb_conjunta', 'MERCADO EXEMPLO', 'despesa', 'casa', 'mercado')`
			);
			big.db.exec('BEGIN');
			for (let i = 0; i < 5000; i++) {
				const d = `2026-${String((i % 11) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`;
				ins.run(1000 + i, 'big' + i, d, d, -1000 - i);
			}
			big.db.exec('COMMIT');
			await big.get('/api/leitura/bootstrap/2026-11'); // aquece
			const t0 = performance.now();
			const res = await big.get('/api/leitura/bootstrap/2026-11');
			const ms = performance.now() - t0;
			expect(res.status).toBe(200);
			expect(ms).toBeLessThan(300);
		} finally {
			big.close();
		}
	});
});
