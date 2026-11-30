// Nível S do plano e04 (specs/tech-architecture/e04-TEST_PLAN_LATEST.md): a lógica das telas
// em Book.view(), com o livro real montado do cenário `base` (tests/fixtures/seed.ts).
// Os testes descrevem o comportamento prometido pelo UAT; os que falham são defeitos reais.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOJE, ledgerFrom, seedDb } from './fixtures/seed';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
const caixaWrite = vi.fn();
vi.mock('../src/lib/write/caixa', () => ({ caixaWrite: (p: unknown) => caixaWrite(p) }));
const fetchLedger = vi.fn();
vi.mock('../src/lib/livro/ledger', async (orig) => ({
	...(await orig<typeof import('../src/lib/livro/ledger')>()),
	fetchLedger: () => fetchLedger()
}));

const { Book } = await import('../src/lib/livro/book.svelte');
const { linhas, soma, somaPorEscopo, metas503020, visaoGeralAno, resumoDevem } =
	await import('../src/lib/livro/ledger');

type B = InstanceType<typeof Book>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- view() é dinâmico (@ts-nocheck no Book)
type V = any;

let dir: string;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let L: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let LJan: any;

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), 'caixa-store-'));
	const db = seedDb(join(dir, 'c.db'));
	L = ledgerFrom(db);
	LJan = ledgerFrom(db, 2027, 1);
	db.close();
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(HOJE);
	caixaWrite.mockReset();
	fetchLedger.mockReset();
	// Book.count() anima o número com requestAnimationFrame, que o Node não tem.
	vi.stubGlobal('requestAnimationFrame', () => 0);
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** Book com o livro real, como fica depois do boot. */
function livro(over: Record<string, unknown> = {}, ledger = L): B {
	const b = new Book();
	b.setState({
		ledger: clone(ledger),
		real: true,
		ledgerError: false,
		email: 'eu@exemplo.invalid',
		auth: true,
		cnt: 1,
		route: 'hoje',
		...over
	});
	return b;
}
const v = (b: B): V => b.view();
/** "R$ 1.234,56" → 1234.56 */
const reais = (s: string) =>
	Number(
		String(s)
			.replace(/[^\d,−-]/g, '')
			.replace(',', '.')
			.replace('−', '-')
	);

/** Textos do protótipo que nunca podem aparecer com o livro real (docs/STATE_MACHINES.md §4.3). */
const AMOSTRA = [
	'Rafael',
	'casa.exemplo',
	'R$ 4.812',
	'R$ 8.214,60',
	'Outubro fechado',
	'Solte aqui',
	'Zaffari',
	'Nubank',
	'Novembro está 6% acima'
];
const ROTAS = [
	'hoje',
	'visao',
	'fluxo',
	'mes',
	'compras',
	'entradas',
	'ia',
	'viagens',
	'mapa',
	'pessoas',
	'custo',
	'devem',
	'ano',
	'metas',
	'importar',
	'pendencias',
	'regras',
	'referencia',
	'conta'
];

describe('e04s03 — casca e contexto', () => {
	it('SC-e04s03-P2-01 nav: 5 grupos; só o da rota atual abre; o item atual em negrito (UAT 2)', () => {
		const nav = v(livro({ route: 'fluxo' })).nav;
		expect(nav.map((m: V) => m.label)).toEqual([
			'Hoje',
			'Entender',
			'Vida & Compromissos',
			'Nossa casa',
			'Operação'
		]);
		expect(nav.filter((m: V) => m.open).map((m: V) => m.label)).toEqual(['Entender']);
		const entender = nav[1];
		expect(entender.subs.find((s: V) => s.fw === 600).label).toBe('Fluxo de caixa');
	});

	it('SC-e04s03-P2-02 migalha "Entender › Fluxo de caixa" (UAT 3)', () => {
		expect(v(livro({ route: 'fluxo' })).crumb).toBe('Entender › Fluxo de caixa');
	});

	it('SC-e04s03-P2-03 contexto do livro só nas rotas do livro (UAT 7)', () => {
		const com = ROTAS.filter((r) => v(livro({ route: r })).showLedgerContext);
		expect(com.sort()).toEqual(['ano', 'compras', 'fluxo', 'hoje', 'mes', 'metas', 'visao']);
	});

	it('SC-e04s03-P1-04 período: Novembro 2026 → Outubro 2026 → Ano 2026 → volta (UAT 8)', () => {
		const b = livro();
		const vistos = [];
		for (let i = 0; i < 4; i++) {
			const x = v(b);
			vistos.push(x.perLabel);
			x.cyclePer();
		}
		expect(vistos).toEqual(['Novembro 2026', 'Outubro 2026', 'Ano 2026', 'Novembro 2026']);
	});

	it('SC-e04s03-P1-05 em janeiro, o mês anterior é Dezembro do ano anterior (UAT 8)', () => {
		const b = livro({}, LJan);
		v(b).cyclePer();
		expect(v(b).perLabel).toBe('Dezembro 2026');
		expect(b.chavesAtivas()).toEqual(['2026-12']);
	});

	it('SC-e04s03-P0-06 escopo: Casa ≤ todos; casa+pessoal+família = todos (UAT 9)', () => {
		const keys = ['2026-11'];
		const todos = soma(linhas(L, keys, null));
		const porEscopo = somaPorEscopo(linhas(L, keys, null));
		const casa = soma(linhas(L, keys, 'casa'));
		expect(casa).toBeLessThanOrEqual(todos);
		expect([...porEscopo.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(todos, 2);
		const b = livro();
		const totais = [];
		for (let i = 0; i < 4; i++) {
			totais.push([v(b).escLabel, reais(v(b).spentNow)]);
			v(b).cycleEsc();
		}
		expect(totais.map((t) => t[0])).toEqual([
			'Casa, pessoal e família',
			'Casa',
			'Pessoal',
			'Família'
		]);
		expect(totais[1][1]).toBeLessThanOrEqual(totais[0][1] as number);
	});

	it('SC-e04s03-P1-07 Caixa × Competência muda o total de um mês com parcela (UAT 10)', () => {
		const b = livro();
		const caixa = v(b).spentNow;
		v(b).toggleBase();
		expect(v(b).baseLabel).toBe('Competência');
		// A parcela 2/3 (R$ 100) caiu no caixa em novembro, mas é competência de outubro.
		expect(v(b).spentNow).not.toBe(caixa);
	});

	it('SC-e04s03-P1-08 período escolhido em Hoje vale em Mês (UAT 11)', () => {
		const b = livro();
		v(b).cyclePer(); // Outubro 2026
		b.nav('mes');
		expect(b.chavesAtivas()).toEqual(['2026-10']);
	});

	it('SC-e04s03-P0-09 privacidade liga o blur nas views antigas (UAT 15)', () => {
		const b = livro();
		expect(v(b).privIc).toBeTruthy();
		v(b).togglePriv();
		expect(b.state.priv).toBe(true);
		expect(JSON.stringify(v(b))).toContain('filter:blur(7px)');
	});

	it('SC-e04s03-P2-21 "Fechar outubro" em novembro e "Fechar dezembro" em janeiro (UAT 56)', () => {
		expect(v(livro()).fecharMesLabel).toBe('Fechar outubro');
		expect(v(livro({}, LJan)).fecharMesLabel).toBe('Fechar dezembro');
	});

	it('SC-e04s03-P2-23 busca ⌘K: até 9 itens e acha toda tela com rota, inclusive Ano (UAT 12, 44)', () => {
		const b = livro({ cmd: true, q: '' });
		expect(v(b).cmdList.length).toBeLessThanOrEqual(9);
		b.setState({ q: 'ano' });
		const telas = v(b)
			.cmdList.filter((c: V) => c.k === 'Tela')
			.map((c: V) => c.n);
		expect(telas).toContain('Ano e projeção');
	});
});

describe('e04s03 — Hoje', () => {
	it('SC-e04s03-P2-10 saudação pela hora, com o nome do livro (UAT 17)', () => {
		for (const [hora, oi] of [
			['09:00', 'Bom dia, Daniel'],
			['15:00', 'Boa tarde, Daniel'],
			['21:00', 'Boa noite, Daniel']
		]) {
			vi.setSystemTime(new Date(`2026-11-20T${hora}:00-03:00`));
			expect(v(livro()).greet).toBe(oi);
		}
	});

	it('SC-e04s03-P0-11 "Custo de vida até agora" = soma recorrente do mês (UAT 18)', () => {
		const rec = (L.months['2026-11'] as { custo_recorrente: number }[]).reduce(
			(a, r) => a + r.custo_recorrente,
			0
		);
		expect(rec).toBeCloseTo(805.9, 2);
		expect(reais(v(livro()).spentNow)).toBeCloseTo(rec, 2);
	});

	it('SC-e04s03-P0-13 "A receber" de Hoje = saldo em aberto de Devem (UAT 20)', () => {
		const x = v(livro());
		expect(reais(x.hojeDevemAReceber)).toBe(resumoDevem(L.vinculos).aReceber);
		expect(reais(x.hojeDevemAReceber)).toBe(2000);
	});

	it('SC-e04s03-P1-12 invariante: com livro real, nenhuma tela expõe texto do protótipo (UAT 19, 25, 53, 57; F9)', () => {
		for (const route of ROTAS) {
			const txt = JSON.stringify(v(livro({ route })));
			for (const a of AMOSTRA) expect(txt, `"${a}" em ${route}`).not.toContain(a);
		}
	});

	it('SC-e04s10-P1-01 invariante: em erro de carga também não aparece o protótipo (SM-LEDGER error)', () => {
		const b = new Book();
		b.setState({ ledger: null, real: true, ledgerError: true, auth: true, route: 'hoje' });
		const x = v(b);
		expect(x.headline).toBe('Não foi possível ler o livro agora.');
		for (const a of AMOSTRA) expect(JSON.stringify(x), a).not.toContain(a);
	});

	it('SC-e04s10-P2-02 metamórfico: livros diferentes dão manchetes diferentes', () => {
		const outro = clone(L);
		for (const r of outro.months['2026-11']) r.custo_recorrente *= 3;
		expect(v(livro({}, outro)).headline).not.toBe(v(livro()).headline);
	});
});

describe('e04s03 — Entender, Vida, Casa, Operação', () => {
	it('SC-e04s03-P1-14 Visão: Consolidado ≥ Casa e ≥ Pessoal em toda categoria (UAT 22)', () => {
		const tot = (p: 'consolidado' | 'casa' | 'pessoal') =>
			new Map(
				visaoGeralAno(L, 2026, p)
					.filter((r: V) => r.kind === 'category')
					.map((r: V) => [r.categoriaId, r.total])
			);
		const cons = tot('consolidado');
		for (const p of ['casa', 'pessoal'] as const) {
			for (const [k, val] of tot(p)) {
				// "Repasse para a Casa" só existe na perspectiva Pessoal, de propósito
				// (ledger.test.ts: "perspectiva pessoal inclui repasse fixo de 10k").
				if (k === 'repasse_casa') continue;
				expect(cons.get(k) ?? 0, `${p}/${k}`).toBeGreaterThanOrEqual(val as number);
			}
		}
	});

	it('SC-e04s03-P2-15 Visão: recolher, expandir e alternar divisões (UAT 23)', () => {
		const b = livro({ route: 'visao' });
		b.collapseAllDivisoes(['01', '11']);
		expect(b.state.collapsedDivisoes).toEqual(['01', '11']);
		b.toggleDivisao('01');
		expect(b.state.collapsedDivisoes).toEqual(['11']);
		b.expandAllDivisoes();
		expect(b.state.collapsedDivisoes).toEqual([]);
	});

	it('SC-e04s03-P1-16 Compras: cada filtro rápido só deixa linhas do tipo (UAT 27)', () => {
		const b = livro({ route: 'compras', per: 2 });
		const ids = (quick: string | null) => {
			b.setState({ quick });
			return b.visRows().map((r: V) => r.id);
		};
		expect(ids('pend')).toEqual(['c4']);
		expect(ids('parc')).toEqual(['c3']);
		expect(ids('extra')).toContain('c5'); // hotel lançado como extraordinário
		v(b)
			.quick.find((q: V) => q.l === 'Parceladas')
			.go();
		v(b)
			.quick.find((q: V) => q.l === 'Parceladas')
			.go();
		expect(b.state.quick).toBeNull();
	});

	it('SC-e04s03-P1-17 50/30/20: blocos somam ~100% e "Não classificado" fica fora (UAT 43)', () => {
		const m = metas503020(L, '2026-11');
		const soma3 = m.blocos.reduce((a: number, x: V) => a + x.pct, 0);
		expect(soma3).toBeGreaterThan(99);
		expect(soma3).toBeLessThan(101);
		const blocos = v(livro({ route: 'metas' })).blocks.map((x: V) => x.n);
		expect(blocos).toHaveLength(3);
	});

	it('SC-e04s03-P2-18 Ano: "Cortar X% de Restaurantes" usa os restaurantes do livro (UAT 44)', () => {
		const b = livro({ route: 'ano', cut: 10 });
		// Restaurantes no livro: R$ 200 (out) + R$ 120 (nov) → média mensal ≠ R$ 2.400 do protótipo.
		expect(reais(v(b).saveM)).not.toBe(240);
		const dez = reais(v(b).saveM);
		b.setState({ cut: 20 });
		expect(reais(v(b).saveM)).toBeCloseTo(dez * 2, 2);
	});

	it('SC-e04s03-P2-19 Custo da casa muda com o período (UAT 49)', () => {
		const b = livro({ route: 'custo' });
		const nov = JSON.stringify(v(b).custoItens);
		v(b).cyclePer();
		expect(JSON.stringify(v(b).custoItens)).not.toBe(nov);
	});

	it('SC-e04s03-P1-20 Pendências = filtro "Sem classificação" de Compras (UAT 52)', () => {
		const b = livro({ route: 'compras', per: 2, quick: 'pend' });
		expect(v(b).pendN).toBe(b.visRows().length);
	});

	it('SC-e04s05-P2-13 Regras: "Uber Trip" mostra a regra e a categoria (UAT 54)', () => {
		const b = livro({ route: 'regras', test: 'Uber Trip' });
		expect(v(b).testRes).toContain('Aplicativos, ônibus e passagens');
	});

	it('SC-e04s05-P3-14 Referência: abrir e fechar uma divisão (UAT 55)', () => {
		const b = livro({ route: 'referencia' });
		const g = v(b).coicop[0];
		expect(g).toBeTruthy();
		g.tog();
		expect(v(b).coicop[0].open).toBe(true);
		v(b).coicop[0].tog();
		expect(v(b).coicop[0].open).toBe(false);
	});
});

describe('e04s02 — escritas na tela (SM-WRITE)', () => {
	it('SC-e04s02-P1-06 "Colocar no mapa" com nome vazio não grava "Nova pessoa" (UAT 46)', async () => {
		const b = livro({ route: 'pessoas', modalAm: true, novaPessoaNome: '' });
		await v(b).saveNovaPessoa();
		expect(caixaWrite).not.toHaveBeenCalled();
	});

	it('SC-e04s02-P1-07 escrita que falha: toast de erro, modal aberto, nome preservado (UAT 63)', async () => {
		caixaWrite.mockRejectedValue(new Error('escrita 500'));
		const b = livro({ route: 'pessoas', modalAm: true, novaPessoaNome: 'Fulana' });
		await v(b).saveNovaPessoa();
		expect((b.state.toast as { m?: string } | null)?.m).toBe('Não foi possível gravar agora');
		expect(b.state.modalAm).toBe(true);
		expect(b.state.novaPessoaNome).toBe('Fulana');
	});

	it('SC-e04s06-P0-05 lote: Desfazer devolve as categorias antigas (UAT 32)', () => {
		const b = livro({ route: 'compras', per: 2, sel: { c1: true, c2: true } });
		const antes = b.visRows().map((r: V) => [r.id, r.cat]);
		v(b).bulkCat({ target: { value: 'Pets e jardim' } });
		expect(
			b
				.visRows()
				.filter((r: V) => r.cat === 'Pets e jardim')
				.map((r: V) => r.id)
				.sort()
		).toEqual(['c1', 'c2']);
		v(b).undo();
		expect(b.visRows().map((r: V) => [r.id, r.cat])).toEqual(antes);
	});

	it('SC-e04s05-P3-16 assistente da casa: "Concluir" grava no livro (UAT 48)', async () => {
		const b = livro({ route: 'mapa', wzStep: 2 });
		await v(b).wzDone();
		expect(caixaWrite).toHaveBeenCalled();
	});

	it('SC-e04s06-P0-04b o seletor de categoria do painel oferece as categorias do livro, não as do protótipo (UAT 31)', () => {
		const nomes = v(livro({ route: 'compras', picker: 'c4' })).pickList.map((c: V) => c.n);
		expect(nomes).toContain('Supermercado e feira');
		expect(nomes).toContain('Pets e jardim');
	});

	it('SC-e04s06-P0-04 reclassificar compra pelo chip chama a escrita (persiste) (UAT 31)', () => {
		const b = livro({ route: 'compras', per: 2, picker: 'c4' });
		v(b).pickList[0].pick();
		expect(caixaWrite).toHaveBeenCalledWith(expect.objectContaining({ op: expect.any(String) }));
	});
});

describe('e04s10 — máquinas de estado da tela (docs/STATE_MACHINES.md)', () => {
	it('SC-e04s10-P2-03 SM-CLOSE: o livro chegar no meio do fechamento não deixa passo vazio (F8)', () => {
		for (let passo = 0; passo <= 5; passo++) {
			const b = livro({ closeStep: passo });
			const x = v(b);
			expect(x.closeOpen).toBe(true);
			const temConteudo = x.cs.summary || x.cs.s5 || x.cs[`s${passo}`];
			expect(temConteudo, `passo ${passo}`).toBeTruthy();
		}
	});

	it('SC-e04s03-P2-22 SM-CLOSE: o rótulo do passo bate com os passos que existem no livro real (UAT 57)', () => {
		const x = v(livro({ closeStep: 0 }));
		expect(x.closeStepLabel).not.toBe('Passo 1 de 6');
	});

	it('SC-e04s10-P2-04 SM-OVERLAY: qualquer sequência de aberturas deixa no máximo 1 sobreposição (F11)', () => {
		const abrir: [string, (b: B) => void][] = [
			['cmd', (b) => v(b).openCmd()],
			['panel', (b) => b.setState({ panel: 'c1' })],
			['picker', (b) => b.setState({ picker: 'c1' })],
			['modalAm', (b) => v(b).openModalAm()],
			['modalLm', (b) => v(b).openModalLm('c1')],
			['close', (b) => v(b).openClose()],
			['wizard', (b) => v(b).startCasaWizard()]
		];
		const abertas = (b: B) => {
			const s = b.state;
			return [
				s.cmd,
				s.panel != null,
				s.picker != null,
				s.modalAm,
				s.modalLm != null,
				s.closeStep >= 0,
				s.wzStep >= 0
			].filter(Boolean).length;
		};
		for (const [a, fa] of abrir) {
			for (const [c, fc] of abrir) {
				if (a === c) continue;
				const b = livro({ route: 'compras' });
				fa(b);
				fc(b);
				expect(abertas(b), `${a} e depois ${c}`).toBeLessThanOrEqual(1);
			}
		}
	});

	it('SC-e04s10-P3-05 SM-TOAST: Desfazer depois que o toast sumiu não quebra (F12)', () => {
		const b = livro();
		b.toast('feito', () => {});
		const x = v(b); // botão desenhado com o toast
		b.setState({ toast: null }); // o timer de 5 s venceu no mesmo frame
		expect(() => x.undo()).not.toThrow();
	});

	it('SC-e04s10-P1-06 SM-LEDGER: recarga depois de escrever mantém o livro se a recarga falhar (F3)', async () => {
		const b = livro();
		caixaWrite.mockResolvedValue(undefined);
		fetchLedger.mockRejectedValue(new Error('rede'));
		await b.gravarPessoa({ id: 'p-x', nome: 'X' });
		expect(b.state.ledger).not.toBeNull();
		expect(JSON.stringify(v(b))).not.toContain('Rafael');
	});
});
