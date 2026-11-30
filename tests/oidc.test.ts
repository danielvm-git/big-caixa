import { describe, it, expect } from 'vitest';
import { createServer, type RequestListener } from 'node:http';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../server/db.mjs';
import { createApp } from '../server/app.mjs';
import { createOidcAuth, parseCookies } from '../server/oidc.mjs';

async function withServer(handler: RequestListener, fn: (baseUrl: string) => Promise<void>) {
	const srv = createServer(handler);
	await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
	const addr = srv.address();
	const port = typeof addr === 'object' && addr ? addr.port : 0;
	try {
		await fn(`http://127.0.0.1:${port}`);
	} finally {
		await new Promise<void>((resolve) => srv.close(() => resolve()));
	}
}

describe('OIDC integration', () => {
	it('parses cookie headers safely', () => {
		expect(parseCookies('__Host-session=abc123; other=x%20y')).toEqual({
			'__Host-session': 'abc123',
			other: 'x y'
		});
		expect(parseCookies(undefined)).toEqual({});
	});

	it('fails fast when OIDC env vars are missing', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'caixa-oidc-'));
		const db = openDb(join(dir, 'caixa.db'));
		try {
			await expect(
				createOidcAuth({
					db,
					issuer: 'https://id.danielvm.net',
					clientId: '',
					clientSecret: '',
					redirectUri: 'https://caixa.danielvm.net/auth/callback',
					postLogoutUri: 'https://caixa.danielvm.net/login/'
				})
			).rejects.toThrow(/OIDC não configurado/);
		} finally {
			db.close();
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('routes /auth/* before static fallback and enforces CSRF on /api/escrita', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'caixa-app-'));
		const buildDir = join(dir, 'build');
		mkdirSync(buildDir);
		writeFileSync(join(buildDir, '200.html'), '<html>fallback</html>');
		const db = openDb(join(dir, 'caixa.db'));

		const app = createApp({
			db,
			whoami: async () => 'danielvm@gmail.com',
			staticDir: buildDir,
			allowedOrigin: 'https://caixa.danielvm.net',
			auth: {
				handle: async (_req, res, url) => {
					if (url.pathname === '/auth/login') {
						res.writeHead(302, { location: 'https://id.danielvm.net/authorize' });
						res.end();
						return true;
					}
					return false;
				}
			}
		});

		try {
			await withServer(app, async (base) => {
				const loginRes = await fetch(`${base}/auth/login`, { redirect: 'manual' });
				expect(loginRes.status).toBe(302);
				expect(loginRes.headers.get('location')).toBe('https://id.danielvm.net/authorize');

				const csrfRes = await fetch(`${base}/api/escrita`, {
					method: 'POST',
					headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
					body: '{}'
				});
				expect(csrfRes.status).toBe(403);
			});
		} finally {
			db.close();
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
