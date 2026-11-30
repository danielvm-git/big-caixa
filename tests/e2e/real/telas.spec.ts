// e04s05 — uma fumaça por tela com o livro real (UAT 21, 24–26, 28–30, 34, 36, 38–40, 45, 47–48, 53, 57–58).
// Os números vêm do cenário `base` (tests/fixtures/seed.ts).
import { expect, test } from '@playwright/test';
import { abrir, menu, pronto } from './helpers';

test.describe('e04s05 — Hoje e fechamento', () => {
	test('SC-e04s05-P1-01 Hoje → Pendências; botão de fechamento abre a tela cheia (UAT 21, 57)', async ({
		page
	}) => {
		await abrir(page);
		await page.getByRole('button', { name: /pendências no livro/ }).click();
		await expect(page).toHaveURL(/\/pendencias\/$/);
		await menu(page, /Fechar outubro/).click();
		await expect(page.getByRole('button', { name: 'Sair do fechamento' })).toBeVisible();
		await expect(page.getByText(/Outubro fechado|Moradia subiu 4%/)).toHaveCount(0);
		await page.getByRole('button', { name: 'Sair do fechamento' }).click();
		await expect(page.getByRole('button', { name: 'Sair do fechamento' })).toHaveCount(0);
	});

	test('SC-e04s05-P2-15 /fechamento/ abre direto a tela cheia (UAT 58)', async ({ page }) => {
		await abrir(page, '/fechamento/');
		await expect(page.getByRole('button', { name: 'Sair do fechamento' })).toBeVisible();
	});

	test('SC-e04s05-P1-01b Hoje sem valores fixos do protótipo (UAT 19)', async ({ page }) => {
		await abrir(page);
		for (const t of ['R$ 4.812', 'R$ 1.150', 'R$ 214', '(5 dias)']) {
			await expect(page.getByText(t, { exact: false })).toHaveCount(0);
		}
	});
});

test.describe('e04s05 — Entender', () => {
	test('SC-e04s05-P2-02 Fluxo mostra os nós do sankey semeado (UAT 24)', async ({ page }) => {
		await abrir(page, '/fluxo/');
		await expect(page.getByText('Para onde foi o dinheiro')).toBeVisible();
		await expect(page.getByText('Supermercado e feira').first()).toBeVisible();
	});

	test('SC-e04s05-P1-03 Mês → categoria → "Ver as compras" filtra Compras; × limpa (UAT 25, 26)', async ({
		page
	}) => {
		await abrir(page, '/mes/');
		await page.getByText('Supermercado e feira').first().click();
		await expect(page.getByText('Maiores lojas')).toBeVisible();
		await expect(page.getByText(/Rafael/)).toHaveCount(0);
		await page.getByRole('button', { name: /Ver as compras de Supermercado e feira/ }).click();
		await expect(page).toHaveURL(/\/compras\/$/);
		const chip = page.locator('span', { hasText: 'Supermercado e feira' }).filter({
			has: page.getByRole('button', { name: '×' })
		});
		await expect(chip).toBeVisible();
		await chip.getByRole('button', { name: '×' }).click();
		await expect(chip).toHaveCount(0);
	});
});

test.describe('e04s05 — Compras', () => {
	test('SC-e04s05-P1-04 ↓↓↓↑ + Enter abre o painel da linha destacada; Esc fecha (UAT 28, 30)', async ({
		page
	}) => {
		await abrir(page, '/compras/');
		await page.getByRole('button', { name: /Alternar período/ }).click();
		await page.getByRole('button', { name: /Alternar período/ }).click(); // Ano 2026: todas as compras
		await page.locator('body').click({ position: { x: 600, y: 5 } });
		for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp'])
			await page.keyboard.press(k);
		await page.keyboard.press('Enter');
		await expect(page.getByText('Compra', { exact: true })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByText('Compra', { exact: true })).toHaveCount(0);
	});

	test('SC-e04s05-P1-05 painel mostra a conta real da compra (UAT 29)', async ({ page }) => {
		await abrir(page, '/compras/');
		await page.getByText('Mercado Exemplo').first().click();
		const painel = page.locator('aside').filter({ hasText: 'Compra' }).last();
		await expect(painel).toContainText('BB Conjunta');
		await expect(painel).not.toContainText('Itaú Visa · fatura out/26');
	});

	test('SC-e04s05-P2-06 período sem compras: "Sem dados nesse período" (UAT 34)', async ({
		page
	}) => {
		await page.clock.setFixedTime(new Date('2026-03-15T10:00:00-03:00'));
		await page.goto('/compras/');
		await pronto(page);
		await expect(page.getByText('Sem dados nesse período')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
	});
});

test.describe('e04s05 — Entradas', () => {
	test('SC-e04s05-P1-07 célula abre a gaveta; filtro filtra; ✕, Esc e clique fora fecham (UAT 36)', async ({
		page
	}) => {
		await abrir(page, '/entradas/');
		const celula = page.getByText(/^\s*250(,00)?\s*$/).first();
		await celula.click();
		const filtro = page.getByPlaceholder(/Filtrar lançamentos/);
		await expect(filtro).toBeVisible();
		await expect(page.getByText('PIX RECEBIDO SEM NOME')).toBeVisible();
		await filtro.fill('nada-casa-com-isso');
		await expect(page.getByText('PIX RECEBIDO SEM NOME')).toHaveCount(0);
		await page.getByRole('button', { name: 'Fechar', exact: true }).click();
		await expect(filtro).toHaveCount(0);
		await celula.click();
		await filtro.press('Escape');
		await expect(filtro).toHaveCount(0);
		await celula.click();
		await page.mouse.click(10, 300);
		await expect(filtro).toHaveCount(0);
	});
});

test.describe('e04s05 — Vida & Compromissos', () => {
	test('SC-e04s05-P2-08 Viagens: ano no título; viagem mostra a compra vinculada (UAT 38, 39)', async ({
		page
	}) => {
		await abrir(page, '/viagens/');
		await expect(page.getByText(/2026: o ano em tempo e estrada/)).toBeVisible();
		await page.getByText('Serra Teste').first().click();
		await expect(page.getByText('Compras Vinculadas')).toBeVisible();
		await expect(page.getByText(/Hotel Serra Exemplo/).first()).toBeVisible();
	});

	test('SC-e04s05-P2-09 IA: 4 cartões, a busca filtra provedores e a tabela de preços lista os modelos (UAT 40)', async ({
		page
	}) => {
		await abrir(page, '/ia/');
		for (const t of [
			'Compromisso Fixo Mensal',
			'Créditos Pré-Pagos Disponíveis',
			'Consumo no Mês Atual',
			'Próxima Renovação'
		]) {
			await expect(page.getByText(t)).toBeVisible();
		}
		await page.getByLabel('Buscar serviço ou modelo').fill('Provedor B');
		// Os cartões de resumo citam todos os provedores; a busca filtra a lista de assinaturas.
		await expect(page.getByRole('button', { name: /Atualizar Saldo/ })).toHaveCount(1);
		await page.getByLabel('Buscar serviço ou modelo').fill('');
		await page.getByRole('button', { name: /Tabela de Preços/ }).click();
		await expect(page.getByText('modelo-a-grande')).toBeVisible();
		await expect(page.getByText('modelo-b-mini')).toBeVisible();
	});
});

test.describe('e04s05 — Nossa casa e Operação', () => {
	test('SC-e04s05-P2-10 Pessoas por círculo; clicar abre a ficha da pessoa (UAT 45, 47)', async ({
		page
	}) => {
		await abrir(page, '/pessoas/');
		await expect(page.getByText('Família', { exact: true })).toBeVisible();
		await page.getByRole('button', { name: /Thiago/ }).click();
		await expect(page.getByRole('heading', { name: /Thiago/ })).toBeVisible();
		await expect(page.getByText('Pessoa — shell LivroApp.')).toHaveCount(0);
	});

	test('SC-e04s05-P3-11 Mapa: os pinos mostram os lugares cadastrados (UAT 48)', async ({
		page
	}) => {
		await abrir(page, '/mapa/');
		await expect(page.getByRole('button', { name: /Mercado do bairro/ })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Montar a casa em 3 passos' })).toHaveCount(0);
	});

	test('SC-e04s05-P2-12 Importar mostra o histórico e não o protótipo (UAT 53)', async ({
		page
	}) => {
		await abrir(page, '/importar/');
		await expect(page.getByText('extrato-itau-2026-11.csv')).toBeVisible();
		await expect(page.getByText(/Solte aqui|R\$ 8\.214,60/)).toHaveCount(0);
	});
});
