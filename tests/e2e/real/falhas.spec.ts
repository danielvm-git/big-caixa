// e04s06 — falhas de rede (UAT 62, 63) e SM-LEDGER no navegador (F3).
import { expect, test } from '@playwright/test';
import { abrir, HOJE } from './helpers';

const LEITURAS = '**/api/leitura/**';

for (const rota of ['/hoje/', '/compras/', '/devem/', '/entradas/', '/ia/', '/viagens/']) {
	test(`SC-e04s06-P1-08 leitura fora do ar em ${rota}: sem "Carregando…" eterno e "Tentar de novo" recupera (UAT 62)`, async ({
		page
	}) => {
		await page.clock.setFixedTime(HOJE);
		await page.route(LEITURAS, (r) => r.abort());
		await page.goto(rota);
		await expect(page.getByText('Carregando…')).toHaveCount(0, { timeout: 5_000 });
		const tentar = page.getByRole('button', { name: /Tentar de novo/ });
		await expect(tentar.first()).toBeVisible();
		await page.unroute(LEITURAS);
		await tentar.first().click();
		await expect(tentar).toHaveCount(0);
	});
}

test('SC-e04s06-P1-08b leitura fora do ar: nunca cai nos dados de exemplo (SM-LEDGER error)', async ({
	page
}) => {
	await page.clock.setFixedTime(HOJE);
	await page.route(LEITURAS, (r) => r.abort());
	await page.goto('/hoje/');
	await expect(page.getByText('Carregando…')).toHaveCount(0, { timeout: 5_000 });
	await expect(page.getByText(/Rafael|R\$ 4\.812|Zaffari/)).toHaveCount(0);
});

test('SC-e04s06-P1-09 escrita com 500: toast de erro, modal aberto, nome preservado (UAT 63)', async ({
	page
}) => {
	await abrir(page, '/pessoas/');
	await page.route('**/api/escrita', (r) =>
		r.fulfill({ status: 500, body: '{"error":"internal"}' })
	);
	await page.getByRole('button', { name: 'Adicionar pessoa' }).click();
	await page.getByPlaceholder('Nome').fill('Fulana');
	await page.getByRole('button', { name: 'Colocar no mapa' }).click();
	await expect(page.getByText('Não foi possível gravar agora')).toBeVisible();
	await expect(page.getByPlaceholder('Nome')).toHaveValue('Fulana');
});

test('SC-e04s10-P1-09 recarga do livro falha depois de gravar: a tela continua no livro real (F3)', async ({
	page
}) => {
	await abrir(page, '/pessoas/');
	await page.route('**/api/escrita', (r) => r.fulfill({ status: 200, body: '{"id":"x"}' }));
	await page.route(LEITURAS, (r) => r.abort());
	await page.getByRole('button', { name: 'Adicionar pessoa' }).click();
	await page.getByPlaceholder('Nome').fill('Sem Recarga');
	await page.getByRole('button', { name: 'Colocar no mapa' }).click();
	await expect(page.getByText(/a tela atualiza ao recarregar/)).toBeVisible();
	await expect(page.getByRole('button', { name: /Thiago/ })).toBeVisible();
	await expect(page.getByText(/Rafael/)).toHaveCount(0);
});
