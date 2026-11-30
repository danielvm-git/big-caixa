import { defineConfig, devices } from '@playwright/test';

// E2E "real" (specs/tech-architecture/e04-TEST_PLAN_LATEST.md §1, nível E): build de
// produção, servidor de verdade e o banco semeado de tests/fixtures/seed.ts.
// Rodar com `npm run test:e2e:real` (o script gera build-e2e/ antes).
// Leitura e escrita usam servidores e bancos separados, para a escrita não mudar os
// números que os testes de leitura conferem.
const LEITURA = 'http://127.0.0.1:4174';
const ESCRITA = 'http://127.0.0.1:4175';

export default defineConfig({
	testDir: 'tests/e2e/real',
	reporter: 'list',
	timeout: 20_000,
	projects: [
		{
			name: 'leitura',
			testIgnore: [/escrita\.spec/, /mobile\.spec/],
			fullyParallel: true,
			use: { baseURL: LEITURA, timezoneId: 'America/Sao_Paulo' }
		},
		{
			name: 'escrita',
			testMatch: /escrita\.spec/,
			fullyParallel: false,
			use: { baseURL: ESCRITA, timezoneId: 'America/Sao_Paulo' }
		},
		{
			name: 'celular',
			testMatch: /mobile\.spec/,
			use: {
				...devices['iPhone 13'],
				defaultBrowserType: 'chromium',
				baseURL: LEITURA,
				timezoneId: 'America/Sao_Paulo'
			}
		}
	],
	webServer: [
		{
			command: 'npx tsx tests/e2e/real/serve.ts 4174',
			url: LEITURA + '/up',
			reuseExistingServer: false,
			timeout: 60_000
		},
		{
			command: 'npx tsx tests/e2e/real/serve.ts 4175',
			url: ESCRITA + '/up',
			reuseExistingServer: false,
			timeout: 60_000
		}
	]
});
