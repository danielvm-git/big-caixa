// e04s06 — escritas de ponta a ponta: tela → API → SQLite → recarregar → tela (UAT 31–33, 37, 41–42, 46)
// + SM-WRITE (uma escrita por clique) nas telas que gravam fora do Book (docs/STATE_MACHINES.md §5).
// Roda no projeto `escrita` (servidor e banco próprios, um teste por vez).
import { expect, test, type Page } from '@playwright/test';
import { abrir, pronto } from './helpers';

const escritas = (page: Page) => {
	const corpos: Record<string, unknown>[] = [];
	page.on('request', (r) => {
		if (r.url().endsWith('/api/escrita') && r.method() === 'POST') corpos.push(r.postDataJSON());
	});
	return corpos;
};

test('SC-e04s06-P0-01 reclassificar entrada grava e continua depois de recarregar (UAT 37)', async ({
	page
}) => {
	await abrir(page, '/entradas/');
	await page
		.getByText(/^\s*250(,00)?\s*$/)
		.first()
		.click();
	const linha = page.locator('.tx-card', { hasText: 'PIX RECEBIDO SEM NOME' });
	await linha.locator('select').selectOption('4.1.001');
	await expect(page.getByText('Classificado como "Salário"')).toBeVisible();
	await page.reload();
	await pronto(page);
	await page
		.getByText(/^\s*250(,00)?\s*$/)
		.first()
		.click();
	await expect(
		page.locator('.tx-card', { hasText: 'PIX RECEBIDO SEM NOME' }).locator('select')
	).toHaveValue('4.1.001');
});

test('SC-e04s06-P0-02 editar gasto do mês de uma assinatura grava (UAT 41)', async ({ page }) => {
	await abrir(page, '/ia/');
	const card = page.locator('div', { hasText: 'Provedor A' }).filter({
		has: page.getByRole('button', { name: /Atualizar Saldo/ })
	});
	await card
		.last()
		.getByRole('button', { name: /Atualizar Saldo/ })
		.click();
	await page.getByLabel('Gasto no Mês Atual (USD):').fill('42.5');
	await page.getByRole('button', { name: 'Salvar Alterações' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.reload();
	await pronto(page);
	await expect(page.getByText(/42[.,]50/).first()).toBeVisible();
});

test('SC-e04s02-P0-02 saldo vazio no modal de IA não zera o saldo (UAT 42)', async ({ page }) => {
	await abrir(page, '/ia/');
	const corpos = escritas(page);
	await page
		.getByRole('button', { name: /Atualizar Saldo/ })
		.first()
		.click();
	await page.getByLabel('Saldo de Créditos Pré-Pagos (USD):').fill('');
	await page.getByLabel('Data de Renovação:').fill('2027-02-01');
	await page.getByRole('button', { name: 'Salvar Alterações' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(corpos).toHaveLength(1);
	expect(corpos[0].balance_usd).toBeUndefined();
});

test('SC-e04s06-P1-03 adicionar pessoa aparece na hora e depois de recarregar (UAT 46)', async ({
	page
}) => {
	const nome = `UAT-${Date.now()}`;
	await abrir(page, '/pessoas/');
	await page.getByRole('button', { name: 'Adicionar pessoa' }).click();
	await page.getByPlaceholder('Nome').fill(nome);
	await page.getByRole('button', { name: 'Colocar no mapa' }).click();
	await expect(page.getByText('Pessoa registrada no livro')).toBeVisible();
	await expect(page.getByRole('button', { name: new RegExp(nome) })).toBeVisible();
	await page.reload();
	await pronto(page);
	await expect(page.getByRole('button', { name: new RegExp(nome) })).toBeVisible();
});

test('SC-e04s06-P0-04 reclassificar compra pelo chip continua depois de recarregar (UAT 31)', async ({
	page
}) => {
	await abrir(page, '/compras/');
	await page.getByText('Loja Misteriosa').first().click();
	await page
		.locator('aside')
		.last()
		.getByRole('button')
		.filter({ hasText: /Sem classificar|Não classificado/ })
		.click();
	await page.getByRole('button', { name: /Pets e jardim/ }).click();
	await expect(page.getByText(/agora é Pets e jardim/)).toBeVisible();
	await page.reload();
	await pronto(page);
	await expect(
		page.locator('div', { hasText: 'Loja Misteriosa' }).filter({ hasText: 'Pets e jardim' }).first()
	).toBeVisible();
});

test('SC-e04s06-P1-06 "Isto é empréstimo / ajuda / racha" abre um formulário (UAT 33)', async ({
	page
}) => {
	await abrir(page, '/compras/');
	await page.getByText('Restaurante Exemplo').first().click();
	await page.getByRole('button', { name: /Isto é empréstimo/ }).click();
	await expect(page.locator('input, select').filter({ visible: true }).first()).toBeVisible();
	await expect(page.getByText(/empréstimo|ajuda|racha/i).nth(1)).toBeVisible();
});

test('SC-e04s06-P2-07 "Criar regra" e "Extraordinária" sobrevivem a recarregar (UAT 33)', async ({
	page
}) => {
	await abrir(page, '/compras/');
	await page.getByText('Restaurante Exemplo').first().click();
	await page.getByRole('button', { name: 'Criar regra a partir desta compra' }).click();
	await page.getByRole('button', { name: 'Marcar como extraordinária' }).click();
	await page.goto('/regras/');
	await pronto(page);
	await expect(page.getByText(/Restaurante Exemplo/)).toBeVisible();
});

test('SC-e04s12-P1-01 SM-WRITE: duplo clique em salvar pessoa grava uma vez (F7)', async ({
	page
}) => {
	await abrir(page, '/pessoas/');
	const corpos = escritas(page);
	await page.getByRole('button', { name: 'Adicionar pessoa' }).click();
	await page.getByPlaceholder('Nome').fill(`Duplo-${Date.now()}`);
	await page.getByRole('button', { name: 'Colocar no mapa' }).dblclick();
	await page.waitForTimeout(500);
	expect(corpos.filter((c) => c.op === 'upsert_pessoa')).toHaveLength(1);
});

test('SC-e04s12-P1-02 SM-WRITE: duplo clique em salvar assinatura grava uma vez', async ({
	page
}) => {
	await abrir(page, '/ia/');
	const corpos = escritas(page);
	await page
		.getByRole('button', { name: /Atualizar Saldo/ })
		.first()
		.click();
	await page.getByLabel('Gasto no Mês Atual (USD):').fill('9');
	await page.getByRole('button', { name: 'Salvar Alterações' }).dblclick();
	await page.waitForTimeout(500);
	expect(corpos.filter((c) => c.op === 'atualizar_ai_subscription')).toHaveLength(1);
});

test('SC-e04s12-P1-03 SM-WRITE: trocar o tipo de uma entrada duas vezes rápido manda uma escrita por troca', async ({
	page
}) => {
	await abrir(page, '/entradas/');
	const corpos = escritas(page);
	await page.getByRole('button', { name: /Conferir novembro/ }).click();
	const sel = page.locator('.tx-card select').first();
	await sel.selectOption('4.1.009');
	await expect(sel).toBeEnabled();
	await sel.selectOption('4.1.001');
	await page.waitForTimeout(500);
	expect(corpos.filter((c) => c.op === 'reclassificar_entrada')).toHaveLength(2);
});

test('SC-e04s08-P1-06 Devem tem um botão para quitar e "Já voltou" sobe (F6)', async ({ page }) => {
	await abrir(page, '/devem/');
	await page
		.getByText(/Thiago/)
		.first()
		.click();
	await page.getByRole('button', { name: /^(Quitar|Marcar como (pago|quitado))/ }).click();
	await page.reload();
	await pronto(page);
	await expect(page.getByText(/R\$ 2\.500,00/).first()).toBeVisible(); // já devolvido: 500 + 2.000
});
