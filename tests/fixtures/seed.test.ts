// e04s01 — fixtures e harness.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../../src/lib/auth/session';
import { fetchLedger } from '../../src/lib/livro/ledger';
import { HOJE, ledgerFrom, seedDb } from './seed';
import { startServer, USER } from './server';

const tmp = () => mkdtempSync(join(tmpdir(), 'caixa-seed-'));

afterEach(() => {
	clearSession();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('e04s01 fixtures', () => {
	it('SC-e04s01-P0-01 seedDb é determinístico: mesmo cenário, mesmo bootstrap', () => {
		const a = tmp();
		const b = tmp();
		try {
			const la = ledgerFrom(seedDb(join(a, 'x.db')));
			const lb = ledgerFrom(seedDb(join(b, 'x.db')));
			// criado_em de pessoas/vinculos é fixo no seed; o resto vem dos dados.
			expect(lb).toEqual(la);
			expect(Object.keys(la.months).sort()).toEqual(['2026-09', '2026-10', '2026-11']);
			expect(la.pessoas.map((p: { nome: string }) => p.nome)).toContain('Daniel');
		} finally {
			rmSync(a, { recursive: true, force: true });
			rmSync(b, { recursive: true, force: true });
		}
	});

	it('SC-e04s01-P0-02 ledgerFrom = o que fetchLedger monta pela API do mesmo banco', async () => {
		const srv = await startServer('base');
		try {
			vi.useFakeTimers({ toFake: ['Date'] });
			vi.setSystemTime(HOJE);
			setSession({ token: 'access', email: USER });
			vi.stubGlobal('fetch', (path: string) => srv.get(path));
			const viaApp = await fetchLedger();
			expect(viaApp).not.toBeNull();
			expect(JSON.parse(JSON.stringify(viaApp))).toEqual(ledgerFrom(srv.db));
		} finally {
			srv.close();
		}
	});
});
