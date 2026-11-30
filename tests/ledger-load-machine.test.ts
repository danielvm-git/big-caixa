// SM-LEDGER (docs/STATE_MACHINES.md): carga e recarga do livro no Book.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

const fetchLedger = vi.fn();
vi.mock('../src/lib/livro/ledger', async (orig) => ({
	...(await orig<typeof import('../src/lib/livro/ledger')>()),
	fetchLedger: () => fetchLedger()
}));

const caixaWrite = vi.fn();
vi.mock('../src/lib/write/caixa', () => ({ caixaWrite: (p: unknown) => caixaWrite(p) }));

const { Book } = await import('../src/lib/livro/book.svelte');

/** Promessa que o teste resolve quando quiser (simula rede lenta). */
function deferred<T>() {
	let resolve!: (v: T) => void;
	let reject!: (e: unknown) => void;
	const promise = new Promise<T>((ok, fail) => {
		resolve = ok;
		reject = fail;
	});
	return { promise, resolve, reject };
}

const L = (tag: string) => ({ tag, pessoas: [], vinculos: [], contas: [] }) as never;
const tagDe = (b: InstanceType<typeof Book>) =>
	(b.state.ledger as unknown as { tag?: string } | null)?.tag;

beforeEach(() => {
	fetchLedger.mockReset();
	caixaWrite.mockReset();
});

describe('SM-LEDGER', () => {
	it('recarga que falha mantém o livro bom (não volta para o exemplo)', async () => {
		const b = new Book();
		fetchLedger.mockResolvedValueOnce(L('v1'));
		await b.loadLedger('eu@x');
		fetchLedger.mockRejectedValueOnce(new Error('rede'));
		await b.reloadLedger();
		expect(tagDe(b)).toBe('v1');
	});

	it('primeira carga que falha vai para erro, sem livro', async () => {
		const b = new Book();
		fetchLedger.mockResolvedValueOnce(null);
		await b.loadLedger('eu@x');
		expect(b.state.ledger).toBeNull();
		expect(b.state.ledgerError).toBe(true);
	});

	it('resposta antiga que chega depois não sobrescreve a nova', async () => {
		const b = new Book();
		const old = deferred<unknown>();
		const fresh = deferred<unknown>();
		fetchLedger.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
		const p1 = b.loadLedger('eu@x');
		const p2 = b.loadLedger('eu@x');
		fresh.resolve(L('novo'));
		await p2;
		old.resolve(L('velho'));
		await p1;
		expect(tagDe(b)).toBe('novo');
	});

	it('propriedade: qualquer ordem de chegada → fica a resposta da última carga pedida', async () => {
		// Todas as permutações de 4 cargas concorrentes.
		const perms = (xs: number[]): number[][] =>
			xs.length <= 1
				? [xs]
				: xs.flatMap((x, i) =>
						perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p])
					);
		for (const order of perms([0, 1, 2, 3])) {
			const b = new Book();
			const ds = [0, 1, 2, 3].map(() => deferred<unknown>());
			ds.forEach((d) => fetchLedger.mockReturnValueOnce(d.promise));
			const ps = ds.map(() => b.loadLedger('eu@x'));
			for (const i of order) {
				ds[i].resolve(L('c' + i));
				await ps[i];
			}
			expect(tagDe(b), `ordem ${order}`).toBe('c3');
		}
	});

	it('duplo clique em gravar pessoa grava uma vez só (idempotência na UI)', async () => {
		const b = new Book();
		const w = deferred<void>();
		caixaWrite.mockReturnValue(w.promise);
		fetchLedger.mockResolvedValue(L('v'));
		const a = b.gravarPessoa({ id: 'p-1', nome: 'Ana' });
		const c = b.gravarPessoa({ id: 'p-2', nome: 'Ana' });
		w.resolve();
		await Promise.all([a, c]);
		expect(caixaWrite).toHaveBeenCalledTimes(1);
	});
});
