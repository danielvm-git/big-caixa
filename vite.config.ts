import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { repoVersion } from './scripts/repo-version.mjs';
// O livro é do Brasil: saudação e datas dos testes valem em Brasília, em qualquer máquina (CI em UTC).
process.env.TZ = 'America/Sao_Paulo';

export default defineConfig({
	define: {
		__APP_VERSION__: JSON.stringify(repoVersion())
	},
	// Em dev, /api vai para o servidor local (npm run dev:server, porta 8787).
	server: { proxy: { '/api': 'http://localhost:8787' } },
	plugins: [
		sveltekit({
			alias: { $lib: 'src/lib' },
			adapter: adapter({
				// O e2e "real" (playwright.real.config.ts) gera um build de produção à parte.
				pages: process.env.CAIXA_BUILD_DIR ?? 'build',
				assets: process.env.CAIXA_BUILD_DIR ?? 'build',
				fallback: '200.html',
				strict: false
			})
		})
	],
	test: {
		include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
		environment: 'node'
	}
});
