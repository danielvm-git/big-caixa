// Servidor do e2e "real": o build de produção (build-e2e/) + server/app.mjs + um SQLite
// novo semeado com o cenário `base`. Usa o mesmo verificador do LOCAL_DEV
// (server/access.mjs) e o mesmo logout local (server/logout.mjs).
//   npx tsx tests/e2e/real/serve.ts <porta>
import { createServer } from 'node:http';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createApp } from '../../../server/app.mjs';
import { localVerifier } from '../../../server/access.mjs';
import { logoutUrl } from '../../../server/logout.mjs';
import { seedDb } from '../../fixtures/seed';

const port = Number(process.argv[2] ?? 4174);
const dir = resolve('test-results', `caixa-e2e-${port}`);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const db = seedDb(join(dir, 'caixa.db'), 'base');

const app = createApp({
	db,
	whoami: localVerifier,
	staticDir: resolve('build-e2e'),
	logoutUrl: logoutUrl({ LOCAL_DEV: 'true' }),
	edgeMode: 'local'
});
createServer(app).listen(port, '127.0.0.1', () => console.log(`e2e real em :${port}`));
