// Sobe o servidor do caixa (server/app.mjs) em cima de um banco semeado, numa porta livre.
import { createServer, type Server } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { createApp } from '../../server/app.mjs';
import { seedDb, type Cenario } from './seed';

export const USER = 'eu@exemplo.invalid';

// Guardado antes de qualquer vi.stubGlobal('fetch') dos testes.
const realFetch = globalThis.fetch;

export type TestServer = {
	base: string;
	db: DatabaseSync;
	logs: Record<string, unknown>[];
	get: (path: string, auth?: boolean) => Promise<Response>;
	post: (body: unknown, auth?: boolean) => Promise<Response>;
	data: <T = any>(path: string) => Promise<T>; // eslint-disable-line @typescript-eslint/no-explicit-any
	close: () => void;
};

export async function startServer(
	cenario: Cenario = 'base',
	opts: { logoutUrl?: string | null } = {}
): Promise<TestServer> {
	const dir = mkdtempSync(join(tmpdir(), 'caixa-uat-'));
	const staticDir = join(dir, 'build');
	mkdirSync(staticDir, { recursive: true });
	writeFileSync(join(staticDir, '200.html'), '<p>spa</p>');
	const db = seedDb(join(dir, 'caixa.db'), cenario);
	const logs: Record<string, unknown>[] = [];
	const whoami = async (req: { headers: Record<string, string | undefined> }) =>
		req.headers['x-test-user'] === USER ? USER : null;
	const server: Server = createServer(
		createApp({
			db,
			whoami,
			staticDir,
			log: (e: object) => void logs.push(e as Record<string, unknown>),
			logoutUrl: opts.logoutUrl ?? null
		})
	);
	await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
	const addr = server.address();
	const base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
	const get = (path: string, auth = true) =>
		realFetch(base + path, { headers: auth ? { 'x-test-user': USER } : {} });
	const post = (body: unknown, auth = true) =>
		realFetch(base + '/api/escrita', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...(auth ? { 'x-test-user': USER } : {}) },
			body: typeof body === 'string' ? body : JSON.stringify(body)
		});
	const data = async (path: string) =>
		((await (await get(path)).json()) as { data: unknown }).data as never;
	return {
		base,
		db,
		logs,
		get,
		post,
		data,
		close: () => {
			server.close();
			db.close();
			rmSync(dir, { recursive: true, force: true });
		}
	};
}
