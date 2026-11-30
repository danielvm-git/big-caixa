/**
 * Máquina de estados da entrada no app (SM-BOOT, ver docs/STATE_MACHINES.md).
 *
 * Antes ela vivia implícita em `+layout.svelte` (`pronta` + `return` antecipado no
 * onMount). Dois caminhos reais acabavam em estado errado:
 *   - /api/me falha 1x → /login → sessão ok → /hoje: "Carregando…" para sempre.
 *   - entrar por /login com sessão → /hoje: livro de exemplo, nunca o real.
 * Aqui a regra é uma tabela pura, testável sem navegador.
 */
export type BootPhase = 'idle' | 'checking' | 'needs-login' | 'loading-ledger' | 'ready';

export type BootEvent =
	| { type: 'enter-app' }
	| { type: 'session'; ok: boolean }
	| { type: 'ledger-loaded' };

/** Próxima fase. Evento que não se aplica à fase atual não muda nada. */
export function nextPhase(phase: BootPhase, event: BootEvent): BootPhase {
	switch (event.type) {
		case 'enter-app':
			// needs-login também volta a conferir: o /login pode ter achado a sessão.
			return phase === 'idle' || phase === 'needs-login' ? 'checking' : phase;
		case 'session':
			if (phase !== 'checking') return phase;
			return event.ok ? 'loading-ledger' : 'needs-login';
		case 'ledger-loaded':
			return phase === 'loading-ledger' ? 'ready' : phase;
	}
}

/** Só estas fases disparam o trabalho assíncrono de entrada. */
export function shouldStart(phase: BootPhase): boolean {
	return phase === 'idle' || phase === 'needs-login';
}

export type BootDeps = {
	/** true se, ao fim, há sessão (servidor, local ou mock). */
	resolveSession: () => Promise<boolean>;
	loadLedger: () => Promise<void>;
	toLogin: () => Promise<void>;
	/** Chamado uma única vez, na primeira chegada a `ready`. */
	onReady: () => void;
};

/**
 * Executa a máquina. O layout chama `enterApp()` toda vez que a URL entra numa rota
 * do app (não só no onMount): é isso que tira o app de `needs-login`.
 */
export function createBoot(deps: BootDeps, onPhase: (p: BootPhase) => void = () => {}) {
	let phase: BootPhase = 'idle';
	const go = (e: BootEvent) => {
		phase = nextPhase(phase, e);
		onPhase(phase);
	};
	return {
		get phase() {
			return phase;
		},
		async enterApp() {
			if (!shouldStart(phase)) return;
			go({ type: 'enter-app' });
			const ok = await deps.resolveSession().catch(() => false);
			go({ type: 'session', ok });
			if (!ok) {
				await deps.toLogin();
				return;
			}
			await deps.loadLedger();
			go({ type: 'ledger-loaded' });
			deps.onReady();
		}
	};
}
