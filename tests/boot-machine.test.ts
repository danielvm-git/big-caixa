// SM-BOOT (docs/STATE_MACHINES.md): teste por modelo da entrada no app.
// Enumera TODAS as sequências de até 6 navegações (app/login, sessão ok/falha) e confere
// as invariantes depois de cada passo. O mesmo teste contra a lógica antiga do
// +layout.svelte acha os dois bugs reais (ver o último `it`).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createBoot, nextPhase, type BootPhase } from '../src/lib/auth/boot';

type Step = { at: 'app' | 'login'; sessionOk: boolean };
const STEPS: Step[] = [
	{ at: 'app', sessionOk: true },
	{ at: 'app', sessionOk: false },
	{ at: 'login', sessionOk: true },
	{ at: 'login', sessionOk: false }
];

function* sequences(max: number): Generator<Step[]> {
	if (max === 0) return;
	for (const s of STEPS) {
		yield [s];
		for (const rest of sequences(max - 1)) yield [s, ...rest];
	}
}

/** O que a página vê depois de uma sequência. */
type World = {
	where: 'app' | 'login';
	shown: 'loading' | 'real' | 'sample' | 'login';
	readyCalls: number;
	ledgerLoads: number;
	loadsWithoutSession: number;
};

type Driver = (steps: Step[]) => Promise<World>;

/** Driver novo: o layout chama enterApp() a cada entrada numa rota do app. */
const newDriver: Driver = async (steps) => {
	let sessionOk = false;
	const w: World = {
		where: 'app',
		shown: 'loading',
		readyCalls: 0,
		ledgerLoads: 0,
		loadsWithoutSession: 0
	};
	let ledger = false;
	let phase: BootPhase = 'idle';
	const boot = createBoot(
		{
			resolveSession: async () => sessionOk,
			loadLedger: async () => {
				w.ledgerLoads++;
				if (!sessionOk) w.loadsWithoutSession++;
				ledger = true;
			},
			toLogin: async () => {
				w.where = 'login';
			},
			onReady: () => w.readyCalls++
		},
		(p) => (phase = p)
	);
	const show = () => {
		w.shown =
			w.where === 'login' ? 'login' : phase === 'ready' ? (ledger ? 'real' : 'sample') : 'loading';
	};
	for (const step of steps) {
		sessionOk = step.sessionOk;
		if (step.at === 'login') {
			// A página /login confere a sessão; com sessão, vai para /hoje (rota do app).
			w.where = 'login';
			if (!sessionOk) {
				show();
				continue;
			}
		}
		w.where = 'app';
		await boot.enterApp();
		show();
	}
	return w;
};

/**
 * Cópia fiel da lógica antiga (onMount roda uma vez, no primeiro carregamento):
 *   if (!hideNav) { sessão? senão goto('/login'); return }   // sem pronta = true
 *   if (sessão) loadLedger; pronta = true
 */
const legacyDriver: Driver = async (steps) => {
	let mounted = false;
	let pronta = false;
	let session = false;
	let ledger = false;
	const w: World = {
		where: 'app',
		shown: 'loading',
		readyCalls: 0,
		ledgerLoads: 0,
		loadsWithoutSession: 0
	};
	for (const step of steps) {
		const sessionOk = step.sessionOk;
		const hideNav = step.at === 'login';
		if (!mounted) {
			mounted = true;
			let leftForLogin = false;
			if (!hideNav) {
				session = sessionOk;
				if (!session) {
					w.where = 'login';
					leftForLogin = true;
				}
			}
			// No /login, a página filha ainda está esperando o /api/me aqui.
			if (!leftForLogin) {
				if (session) {
					w.ledgerLoads++;
					ledger = true;
				}
				pronta = true;
				w.readyCalls++;
			}
		}
		if (hideNav) {
			w.where = 'login';
			if (!sessionOk) {
				w.shown = 'login';
				continue;
			}
			session = true;
		}
		w.where = 'app';
		w.shown = pronta ? (ledger ? 'real' : 'sample') : 'loading';
	}
	return w;
};

async function firstViolation(driver: Driver): Promise<{ steps: Step[]; why: string } | null> {
	for (const steps of sequences(6)) {
		const w = await driver(steps);
		const last = steps[steps.length - 1];
		if (w.readyCalls > 1) return { steps, why: 'onReady mais de uma vez' };
		if (w.loadsWithoutSession > 0) return { steps, why: 'livro carregado sem sessão' };
		// Vivacidade: terminou numa rota do app com sessão válida → mostra o livro real.
		if (last.sessionOk && w.where === 'app' && w.shown !== 'real')
			return { steps, why: `mostra ${w.shown} com sessão válida` };
		// Sem sessão nunca mostra dados.
		if (!last.sessionOk && last.at === 'app' && w.shown === 'real' && w.ledgerLoads === 0)
			return { steps, why: 'dados sem sessão' };
	}
	return null;
}

describe('SM-BOOT', () => {
	it('tabela: needs-login volta a conferir; ready é absorvente', () => {
		expect(nextPhase('needs-login', { type: 'enter-app' })).toBe('checking');
		expect(nextPhase('ready', { type: 'enter-app' })).toBe('ready');
		expect(nextPhase('ready', { type: 'session', ok: false })).toBe('ready');
		expect(nextPhase('idle', { type: 'ledger-loaded' })).toBe('idle');
	});

	it('modelo: nenhuma sequência de até 6 navegações viola as invariantes', async () => {
		expect(await firstViolation(newDriver)).toBeNull();
	});

	it('regressões dos dois bugs reproduzidos no build de produção', async () => {
		// A: /api/me falha 1x → /login acha a sessão → /hoje
		expect(
			(
				await newDriver([
					{ at: 'app', sessionOk: false },
					{ at: 'login', sessionOk: true }
				])
			).shown
		).toBe('real');
		// B: entra direto em /login com sessão → /hoje
		expect((await newDriver([{ at: 'login', sessionOk: true }])).shown).toBe('real');
	});

	it('o mesmo modelo acha os bugs na lógica antiga (o teste teria pego)', async () => {
		const v = await firstViolation(legacyDriver);
		expect(v).not.toBeNull();
		expect(v!.why).toMatch(/mostra (loading|sample) com sessão válida/);
	});

	it('o layout chama enterApp a cada rota do app, não só no onMount', () => {
		const src = fs.readFileSync(path.resolve(__dirname, '../src/routes/+layout.svelte'), 'utf-8');
		expect(src).toContain('createBoot(');
		expect(src).toMatch(/\$effect\([\s\S]*enterApp\(\)/);
		expect(src).not.toContain('pronta');
	});
});
