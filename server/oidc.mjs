// Autenticação OIDC (Pocket ID) com PKCE, sessão em SQLite e logout via id_token_hint.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import * as client from 'openid-client';

const SESSION_COOKIE = '__Host-session';
const TX_COOKIE = '__Host-oidc_tx';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const TX_TTL_MS = 5 * 60 * 1000;

/** @param {number} bytes */
function randomToken(bytes = 32) {
	return randomBytes(bytes).toString('base64url');
}

/**
 * @param {string} a
 * @param {string} b
 */
function safeEqual(a, b) {
	const ba = Buffer.from(a);
	const bb = Buffer.from(b);
	return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/**
 * @param {string | undefined} header
 * @returns {Record<string, string>}
 */
export function parseCookies(header) {
	/** @type {Record<string, string>} */
	const out = {};
	if (!header) return out;
	for (const part of header.split(';')) {
		const idx = part.indexOf('=');
		if (idx <= 0) continue;
		const k = part.slice(0, idx).trim();
		const v = part.slice(idx + 1).trim();
		if (k) out[k] = decodeURIComponent(v);
	}
	return out;
}

/**
 * @param {string} name
 * @param {string} value
 * @param {{ maxAge: number, secure: boolean }} opts
 */
function formatCookie(name, value, { maxAge, secure }) {
	const parts = [
		`${name}=${encodeURIComponent(value)}`,
		'Path=/',
		`Max-Age=${maxAge}`,
		'HttpOnly',
		'SameSite=Lax'
	];
	if (secure) parts.push('Secure');
	return parts.join('; ');
}

/**
 * @param {{
 *   db: import('node:sqlite').DatabaseSync,
 *   issuer: string,
 *   clientId: string,
 *   clientSecret: string,
 *   redirectUri: string,
 *   postLogoutUri: string,
 *   requiredGroup?: string
 * }} cfg
 */
export async function createOidcAuth(cfg) {
	const {
		db,
		issuer,
		clientId,
		clientSecret,
		redirectUri,
		postLogoutUri,
		requiredGroup = 'household'
	} = cfg;

	if (!issuer || !clientId || !clientSecret) {
		throw new Error('OIDC não configurado (OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET)');
	}

	db.exec(`
		CREATE TABLE IF NOT EXISTS oidc_sessions (
			sid TEXT PRIMARY KEY,
			sub TEXT NOT NULL,
			email TEXT NOT NULL,
			id_token TEXT NOT NULL,
			expires_at INTEGER NOT NULL
		);
	`);

	const config = await client.discovery(new URL(issuer), clientId, clientSecret);
	const secure = redirectUri.startsWith('https://');
	/** @type {Map<string, { state: string, nonce: string, codeVerifier: string, expiresAt: number }>} */
	const txs = new Map();

	const insertStmt = db.prepare(
		'INSERT INTO oidc_sessions (sid, sub, email, id_token, expires_at) VALUES (?, ?, ?, ?, ?)'
	);
	const selectStmt = db.prepare(
		'SELECT sid, sub, email, id_token, expires_at FROM oidc_sessions WHERE sid = ?'
	);
	const deleteStmt = db.prepare('DELETE FROM oidc_sessions WHERE sid = ?');
	const pruneStmt = db.prepare('DELETE FROM oidc_sessions WHERE expires_at <= ?');

	/** @param {import('node:http').IncomingMessage} req */
	async function whoami(req) {
		const cookies = parseCookies(req.headers.cookie);
		const sid = cookies[SESSION_COOKIE];
		if (!sid) return null;
		const row = /** @type {{ email: string, expires_at: number } | undefined} */ (
			selectStmt.get(sid)
		);
		if (!row) return null;
		if (Date.now() >= row.expires_at) {
			deleteStmt.run(sid);
			return null;
		}
		return row.email;
	}

	/**
	 * @param {import('node:http').IncomingMessage} req
	 * @param {import('node:http').ServerResponse} res
	 * @param {URL} url
	 * @returns {Promise<boolean>}
	 */
	async function handle(req, res, url) {
		const path = url.pathname;

		if (path === '/auth/login' && req.method === 'GET') {
			const now = Date.now();
			for (const [k, v] of txs) {
				if (now >= v.expiresAt) txs.delete(k);
			}
			const txid = randomToken(32);
			const state = client.randomState();
			const nonce = client.randomNonce();
			const codeVerifier = client.randomPKCECodeVerifier();
			const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);

			txs.set(txid, { state, nonce, codeVerifier, expiresAt: now + TX_TTL_MS });

			const authUrl = client.buildAuthorizationUrl(config, {
				redirect_uri: redirectUri,
				scope: 'openid profile email groups',
				state,
				nonce,
				code_challenge: codeChallenge,
				code_challenge_method: 'S256'
			});

			res.writeHead(302, {
				location: authUrl.href,
				'set-cookie': formatCookie(TX_COOKIE, txid, {
					maxAge: Math.floor(TX_TTL_MS / 1000),
					secure
				}),
				'cache-control': 'no-store'
			});
			res.end();
			return true;
		}

		if (path === '/auth/callback' && req.method === 'GET') {
			const cookies = parseCookies(req.headers.cookie);
			const txid = cookies[TX_COOKIE];
			const clearTx = formatCookie(TX_COOKIE, '', { maxAge: 0, secure });

			if (!txid || !txs.has(txid)) {
				res.writeHead(400, { 'content-type': 'text/plain', 'set-cookie': clearTx });
				res.end('missing login transaction');
				return true;
			}
			const tx =
				/** @type {{ state: string, nonce: string, codeVerifier: string, expiresAt: number }} */ (
					txs.get(txid)
				);
			txs.delete(txid);

			if (Date.now() >= tx.expiresAt) {
				res.writeHead(400, { 'content-type': 'text/plain', 'set-cookie': clearTx });
				res.end('expired login transaction');
				return true;
			}

			const gotState = url.searchParams.get('state') ?? '';
			if (!safeEqual(gotState, tx.state)) {
				res.writeHead(400, { 'content-type': 'text/plain', 'set-cookie': clearTx });
				res.end('invalid state');
				return true;
			}

			const currentUrl = new URL(url.pathname + url.search, redirectUri);
			const tokens = await client.authorizationCodeGrant(config, currentUrl, {
				pkceCodeVerifier: tx.codeVerifier,
				expectedState: tx.state,
				expectedNonce: tx.nonce
			});

			const claims = tokens.claims();
			if (!claims || !tokens.id_token) {
				res.writeHead(401, { 'content-type': 'text/plain', 'set-cookie': clearTx });
				res.end('missing id_token');
				return true;
			}

			const groups = Array.isArray(claims.groups) ? claims.groups : [];
			if (requiredGroup && !groups.includes(requiredGroup)) {
				res.writeHead(403, { 'content-type': 'text/plain', 'set-cookie': clearTx });
				res.end('forbidden: missing required group');
				return true;
			}

			const email = String(
				claims.email || claims.preferred_username || claims.sub || ''
			).toLowerCase();
			if (!email) {
				res.writeHead(401, { 'content-type': 'text/plain', 'set-cookie': clearTx });
				res.end('missing user identifier');
				return true;
			}

			const sid = randomToken(32);
			const now = Date.now();
			pruneStmt.run(now);
			insertStmt.run(sid, String(claims.sub), email, tokens.id_token, now + SESSION_TTL_MS);

			res.writeHead(302, {
				location: '/hoje/',
				'set-cookie': [
					clearTx,
					formatCookie(SESSION_COOKIE, sid, {
						maxAge: Math.floor(SESSION_TTL_MS / 1000),
						secure
					})
				],
				'cache-control': 'no-store'
			});
			res.end();
			return true;
		}

		if (
			(path === '/auth/logout' || path === '/logout') &&
			(req.method === 'GET' || req.method === 'POST')
		) {
			const cookies = parseCookies(req.headers.cookie);
			const sid = cookies[SESSION_COOKIE];
			let idTokenHint = '';
			if (sid) {
				const row = /** @type {{ id_token: string } | undefined} */ (selectStmt.get(sid));
				if (row) idTokenHint = row.id_token;
				deleteStmt.run(sid);
			}

			const clearSession = formatCookie(SESSION_COOKIE, '', { maxAge: 0, secure });
			let target = postLogoutUri || '/login/';
			if (idTokenHint && config.serverMetadata().end_session_endpoint) {
				target = client.buildEndSessionUrl(config, {
					id_token_hint: idTokenHint,
					post_logout_redirect_uri: postLogoutUri
				}).href;
			}

			res.writeHead(302, {
				location: target,
				'set-cookie': clearSession,
				'cache-control': 'no-store'
			});
			res.end();
			return true;
		}

		return false;
	}

	return { whoami, handle };
}
