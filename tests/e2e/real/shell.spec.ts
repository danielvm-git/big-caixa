// e04s04 (casca e navegação) + e04s11 (SM-BOOT no navegador de verdade).
import { expect, test } from '@playwright/test';
import { abrir, HOJE, menu, pronto } from './helpers';

test.describe('e04s04 — casca', () => {
	test('SC-e04s04-P1-01 / abre Hoje com o livro real e os 5 grupos (UAT 1)', async ({ page }) => {
		await page.clock.setFixedTime(HOJE);
		await page.goto('/');
		await expect(page).toHaveURL(/\/hoje\/$/);
		await pronto(page);
		for (const g of ['Hoje', 'Entender', 'Vida & Compromissos', 'Nossa casa', 'Operação']) {
			await expect(menu(page, new RegExp(g))).toBeVisible();
		}
		// NFR: Hoje interativo em menos de 2 s.
		await expect(page.getByText(/Custo de vida/)).toBeVisible({ timeout: 2_000 });
		await expect(page.getByText(/Daniel/).first()).toBeVisible();
	});

	test('SC-e04s04-P2-10 todo botão só de ícone tem nome acessível (privacidade, tema)', async ({
		page
	}) => {
		await abrir(page);
		const semNome = await page
			.locator('header button')
			.evaluateAll((bs) =>
				bs
					.filter(
						(b) =>
							!(b.getAttribute('aria-label') || b.textContent?.replace(/[\uE000-\uF8FF\s]/g, ''))
					)
					.map((b) => b.outerHTML.slice(0, 80))
			);
		expect(semNome).toEqual([]);
	});

	test('SC-e04s04-P1-02 link direto para /devem/ e voltar do navegador (UAT 4)', async ({
		page
	}) => {
		await abrir(page, '/hoje/');
		await page.goto('/devem/');
		await pronto(page);
		await expect(page.getByRole('heading', { name: 'Quem deve a quem' })).toBeVisible();
		await expect(menu(page, 'Quem deve a quem')).toBeVisible(); // grupo "Nossa casa" aberto
		await page.goBack();
		await expect(page).toHaveURL(/\/hoje\/$/);
		await expect(page.getByText(/Custo de vida/)).toBeVisible();
	});

	test('SC-e04s04-P1-03 recarregar em /mes/ continua em Mês (UAT 5)', async ({ page }) => {
		await abrir(page, '/mes/');
		await page.reload();
		await pronto(page);
		await expect(page).toHaveURL(/\/mes\/$/);
		await expect(page.getByText('Entender › Mês e categorias')).toBeVisible();
	});

	test('SC-e04s04-P2-04 rota desconhecida não fica em branco nem presa (UAT 6)', async ({
		page
	}) => {
		await page.clock.setFixedTime(HOJE);
		await page.goto('/naoexiste/');
		await expect(page.getByText('Carregando…')).toHaveCount(0, { timeout: 5_000 });
		const texto =
			(await page
				.locator('main')
				.textContent({ timeout: 2_000 })
				.catch(() => '')) ?? '';
		const foiParaHoje = /\/hoje\/$/.test(page.url());
		expect(foiParaHoje || /não encontrad/i.test(texto)).toBe(true);
	});
});

test.describe('e04s11 — SM-BOOT no navegador (docs/STATE_MACHINES.md F1, F2)', () => {
	test('SC-e04s11-P0-01 /api/me falha 1x → /login → sessão ok → Hoje mostra o livro real (F1)', async ({
		page
	}) => {
		await page.clock.setFixedTime(HOJE);
		let chamadas = 0;
		await page.route('**/api/me', (route) => {
			chamadas++;
			return chamadas === 1
				? route.fulfill({ status: 401, body: '{"error":"unauthorized"}' })
				: route.continue();
		});
		await page.goto('/hoje/');
		await expect(page).toHaveURL(/\/hoje\/$/, { timeout: 8_000 });
		await pronto(page);
		await expect(page.getByText(/Custo de vida/)).toBeVisible();
		await expect(page.getByText(/Rafael/)).toHaveCount(0);
		expect(chamadas).toBeGreaterThanOrEqual(2);
	});

	test('SC-e04s11-P0-02 entrar por /login/ com sessão leva ao livro real, não ao exemplo (F2)', async ({
		page
	}) => {
		await page.clock.setFixedTime(HOJE);
		await page.goto('/login/');
		await expect(page).toHaveURL(/\/hoje\/$/, { timeout: 8_000 });
		await pronto(page);
		await expect(page.getByText(/Daniel/).first()).toBeVisible();
		await expect(page.getByText(/Rafael|casa\.exemplo/)).toHaveCount(0);
	});

	test('SC-e04s11-P1-03 /api/me fora do ar em todas as tentativas: vai para /login, sem spinner eterno', async ({
		page
	}) => {
		await page.clock.setFixedTime(HOJE);
		await page.route('**/api/me', (route) => route.abort());
		await page.goto('/hoje/');
		await expect(page).toHaveURL(/\/login\/$/, { timeout: 8_000 });
		await expect(page.getByText('Carregando…')).toHaveCount(0);
	});
});
