// Entrada do servidor (container no Oracle, atrás do Cloudflare Access).
//   CAIXA_DB                caminho do SQLite (padrão /data/caixa.db)
//   PORT                    porta (padrão 3000)
//   CF_ACCESS_TEAM_DOMAIN   ex.: danielvm.cloudflareaccess.com
//   CF_ACCESS_AUD           "Application Audience (AUD) Tag" do app no Access
//   CAIXA_ALLOWED_EMAILS    e-mails aceitos, separados por vírgula
//   LOCAL_DEV=true          só em desenvolvimento: dispensa o Access
//   TRUST_PROXY_USER=true   borda ForwardAuth (Tinyauth): confia em Remote-User/Remote-Email
//   LOGOUT_URL              logout da borda (obrigatório com TRUST_PROXY_USER),
//                           ex.: https://auth.danielvm.net/logout
//   LOGOUT_RETURN_URL       landing depois do logout (padrão /login/)
import { createServer } from 'node:http';
import * as Sentry from '@sentry/node';
import { accessVerifier, localVerifier, proxyUserVerifier } from './access.mjs';
import { createApp } from './app.mjs';
import { edgeMode, logoutReturnUrl, logoutUrl } from './logout.mjs';
import { openDb } from './db.mjs';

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

const whoami =
	env.LOCAL_DEV === 'true'
		? localVerifier
		: env.TRUST_PROXY_USER === 'true'
			? proxyUserVerifier()
			: accessVerifier({
					teamDomain: env.CF_ACCESS_TEAM_DOMAIN ?? '',
					aud: env.CF_ACCESS_AUD ?? '',
					allowedEmails: (env.CAIXA_ALLOWED_EMAILS ?? '').split(',')
				});

const logout = logoutUrl(env);
if (!logout) log({ event: 'config', warning: 'LOGOUT_URL ausente: GET /logout responde 501' });

const db = openDb(env.CAIXA_DB ?? '/data/caixa.db');
const app = createApp({
	db,
	whoami,
	staticDir: new URL('../build', import.meta.url).pathname,
	log,
	logoutUrl: logout,
	edgeMode: edgeMode(env),
	logoutReturnUrl: logoutReturnUrl(env)
});
const port = Number(env.PORT ?? 3000);

const server = createServer(app);
server.listen(port, () => log({ event: 'listening', port }));

const stop = () => server.close(() => (db.close(), process.exit(0)));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
