<script lang="ts">
	import '../app.css';
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { fetchServerSession } from '$lib/auth/api';
	import { getSession, initSessionContext, setSession } from '$lib/auth/session';
	import { createBoot, type BootPhase } from '$lib/auth/boot';
	import { goto } from '$app/navigation';
	import { log } from '$lib/log';
	import LivroApp from '$lib/livro/LivroApp.svelte';
	import { book } from '$lib/livro/book.svelte';
	import { filtros } from '$lib/filters';

	let { children } = $props();

	initSessionContext();

	const hideNav = $derived(page.url.pathname.startsWith('/login'));
	// SM-BOOT (src/lib/auth/boot.ts, docs/STATE_MACHINES.md).
	let phase = $state<BootPhase>('idle');

	async function resolveSession(): Promise<boolean> {
		if (import.meta.env.VITE_AUTH_MODE === 'local') {
			setSession({ token: 'local-token', email: 'daniel@casa.exemplo' });
			return true;
		}
		try {
			const sessao = await fetchServerSession();
			if (sessao) setSession(sessao);
		} catch {
			// Falha de rede: cai no /login, que confere de novo.
		}
		if (!getSession() && !import.meta.env.PROD) {
			setSession({ token: 'local-token', email: 'daniel@casa.exemplo' });
		}
		return !!getSession();
	}

	const boot = createBoot(
		{
			resolveSession,
			loadLedger: async () => {
				const sessao = getSession();
				if (sessao && sessao.token !== 'mock-token') await book.loadLedger(sessao.email);
			},
			toLogin: () => goto('/login/'),
			onReady: () => {
				book.set({ auth: true });
				book.mountKeys();
				book.count();
				log('info', 'layout_mount', { route: page.url.pathname });
			}
		},
		(p) => (phase = p)
	);

	// Toda entrada numa rota do app (inclusive vindo do /login) roda a máquina.
	$effect(() => {
		if (!hideNav) untrack(() => void boot.enterApp());
	});

	onMount(() => () => book.unmountKeys());

	$effect(() => {
		const path = page.url.pathname.replace(/\/$/, '') || '/hoje';
		const route =
			{
				'/hoje': 'hoje',
				'/visao': 'visao',
				'/fluxo': 'fluxo',
				'/mes': 'mes',
				'/compras': 'compras',
				'/entradas': 'entradas',
				'/ia': 'ia',
				'/viagens': 'viagens',
				'/projetos': 'projetos',
				'/mapa': 'mapa',
				'/pessoas': 'pessoas',
				'/pessoa': 'pessoa',
				'/empregados': 'empregados',
				'/custo': 'custo',
				'/devem': 'devem',
				'/ano': 'ano',
				'/metas': 'metas',
				'/importar': 'importar',
				'/pendencias': 'pendencias',
				'/regras': 'regras',
				'/referencia': 'referencia',
				'/conta': 'conta',
				'/mobile': 'mobile',
				'/fechamento': 'hoje'
			}[path] ?? null;
		if (route && getSession()) book.set({ auth: true });
		untrack(() => {
			if (route && book.state.route !== route) book.setState({ route, panel: null });
			if (path === '/fechamento' && book.state.closeStep < 0) book.set({ closeStep: 0 });
		});
	});

	$effect(() => {
		document.documentElement.dataset.theme = $filtros.tema;
	});
</script>

{#if hideNav}
	{@render children()}
{:else if phase === 'ready'}
	<LivroApp>{@render children()}</LivroApp>
{:else}
	<p class="boot">Carregando…</p>
{/if}

<style>
	.boot {
		padding: 24px;
	}
</style>
