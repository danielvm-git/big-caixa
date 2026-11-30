// Entrada do servidor (container no Oracle, com OIDC nativo via Pocket ID).
//   CAIXA_DB                caminho do SQLite (padrão /data/caixa.db)
//   PORT                    porta (padrão 3000)
//   OIDC_ISSUER             ex.: https://id.danielvm.net
//   OIDC_CLIENT_ID          Client ID do Pocket ID
//   OIDC_CLIENT_SECRET      Client Secret do Pocket ID
//   OIDC_REDIRECT_URL       padrão https://caixa.danielvm.net/auth/callback
//   OIDC_POST_LOGOUT_URL    padrão https://caixa.danielvm.net/login/
//   OIDC_REQUIRED_GROUP     padrão household
//   LOCAL_DEV=true          só em desenvolvimento: dispensa o OIDC
import { createServer } from 'node:http';
import * as Sentry from '@sentry/node';
import { localVerifier } from './access.mjs';
import { createApp } from './app.mjs';
import { openDb } from './db.mjs';
import { createOidcAuth } from './oidc.mjs';

const env = process.env;
if (env.SENTRY_DSN) {
	Sentry.init({
		dsn: env.SENTRY_DSN,
		environment: env.NODE_ENV ?? 'production',
		sendDefaultPii: false,
		tracesSampleRate: 0
	});
}
const log = (event) => console.log(JSON.stringify({ time: new Date().toISOString(), ...event }));

const db = openDb(env.CAIXA_DB ?? '/data/caixa.db');

let whoami = localVerifier;
/** @type {'local' | 'oidc'} */
let mode = 'local';
let auth;
let allowedOrigin;

if (env.LOCAL_DEV !== 'true') {
	const redirectUri = env.OIDC_REDIRECT_URL ?? 'https://caixa.danielvm.net/auth/callback';
	allowedOrigin = new URL(redirectUri).origin;
	auth = await createOidcAuth({
		db,
		issuer: env.OIDC_ISSUER ?? 'https://id.danielvm.net',
		clientId: env.OIDC_CLIENT_ID ?? '',
		clientSecret: env.OIDC_CLIENT_SECRET ?? '',
		redirectUri,
		postLogoutUri: env.OIDC_POST_LOGOUT_URL ?? 'https://caixa.danielvm.net/login/',
		requiredGroup: env.OIDC_REQUIRED_GROUP ?? 'household'
	});
	whoami = auth.whoami;
	mode = 'oidc';
}

const app = createApp({
	db,
	whoami,
	auth,
	allowedOrigin,
	edgeMode: mode,
	staticDir: new URL('../build', import.meta.url).pathname,
	log
});
const port = Number(env.PORT ?? 3000);

const server = createServer(app);
server.listen(port, () => log({ event: 'listening', port }));

const stop = () => server.close(() => (db.close(), process.exit(0)));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
