// e04s04 — ferramentas do cabeçalho e conta (UAT 12–16, 59–61) + SM-OVERLAY no navegador.
import { expect, test } from '@playwright/test';
import { abrir, dinheiroSemBlur, menu, pronto } from './helpers';

test.describe('e04s04 — cabeçalho', () => {
	test('SC-e04s04-P2-05 ⌘K: foco no campo, filtra, navega e fecha (UAT 12–14)', async ({
		page
	}) => {
		await abrir(page);
		await page.keyboard.press('ControlOrMeta+k');
		const campo = page.getByPlaceholder(/Buscar lojas, compras/);
		await expect(campo).toBeFocused();
		await campo.fill('regr');
		await page
			.getByRole('button', { name: /Regras/ })
			.first()
			.click();
		await expect(campo).toHaveCount(0);
		await expect(page).toHaveURL(/\/regras\/$/);
		// Esc fecha; reabrir vem vazio.
		await page.keyboard.press('ControlOrMeta+k');
		await campo.fill('xyz');
		await page.keyboard.press('Escape');
		await expect(campo).toHaveCount(0);
		await page.keyboard.press('ControlOrMeta+k');
		await expect(campo).toHaveValue('');
		// Clique fora fecha.
		await page.mouse.click(5, 5);
		await expect(campo).toHaveCount(0);
	});

	for (const rota of ['/hoje/', '/mes/', '/compras/', '/devem/', '/entradas/', '/ia/']) {
		test(`SC-e04s04-P0-06 privacidade: nenhum valor legível em ${rota} (UAT 15)`, async ({
			page
		}) => {
			await abrir(page, rota);
			await page.locator('button[title="Modo privacidade"]').click();
			await page.waitForTimeout(300); // dados carregados por fetch em algumas telas
			expect(await dinheiroSemBlur(page)).toEqual([]);
		});
	}

	test('SC-e04s04-P0-06b privacidade continua ligada ao navegar', async ({ page }) => {
		await abrir(page);
		await page.locator('button[title="Modo privacidade"]').click();
		await menu(page, /Entender/).click();
		await menu(page, 'Mês e categorias').click();
		await pronto(page);
		expect(await dinheiroSemBlur(page)).toEqual([]);
	});

	test('SC-e04s04-P3-07 tema troca o fundo e continua ao navegar (UAT 16)', async ({ page }) => {
		await abrir(page);
		const fundo = () =>
			page.locator('aside').evaluate((el) => getComputedStyle(el).backgroundColor);
		const claro = await fundo();
		await page.locator('button[title="Claro/escuro"]').click();
		const escuro = await fundo();
		expect(escuro).not.toBe(claro);
		await menu(page, /Nossa casa/).click();
		expect(await fundo()).toBe(escuro);
	});

	test('SC-e04s10-P2-07 SM-OVERLAY: Esc fecha qualquer sobreposição aberta (F11)', async ({
		page
	}) => {
		await abrir(page, '/pessoas/');
		await page.getByRole('button', { name: 'Adicionar pessoa' }).click();
		await expect(page.getByPlaceholder('Nome')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByPlaceholder('Nome')).toHaveCount(0);
	});

	test('SC-e04s10-P2-08 SM-OVERLAY: ⌘K com um modal aberto não empilha duas sobreposições (F11)', async ({
		page
	}) => {
		await abrir(page, '/pessoas/');
		await page.getByRole('button', { name: 'Adicionar pessoa' }).click();
		await page.keyboard.press('ControlOrMeta+k');
		const abertas =
			(await page.getByPlaceholder('Nome').count()) +
			(await page.getByPlaceholder(/Buscar lojas, compras/).count());
		expect(abertas).toBeLessThanOrEqual(1);
	});
});

test.describe('e04s04 — conta e sessão', () => {
	test('SC-e04s04-P2-08 Conta mostra o e-mail de /api/me; sessão expirada mantém a tela (UAT 59, 60)', async ({
		page
	}) => {
		await abrir(page);
		await page.getByRole('button', { name: 'R', exact: true }).click();
		await expect(page).toHaveURL(/\/conta\/$/);
		await expect(page.getByText('local@localhost')).toBeVisible();
		await page.getByRole('button', { name: 'Simular sessão expirada' }).click();
		await expect(page.getByText('Sua sessão terminou')).toBeVisible();
		await page.getByRole('button', { name: 'Entrar de novo' }).click();
		await expect(page.getByText('Sua sessão terminou')).toHaveCount(0);
		await expect(page).toHaveURL(/\/conta\/$/);
	});

	test('SC-e04s04-P2-09 Sair chama /logout, que manda para o logout da borda (UAT 61)', async ({
		page
	}) => {
		await abrir(page, '/conta/');
		// Em modo local o servidor sempre tem sessão, então /login/ entra de novo sozinho.
		// O que dá para provar aqui é o caminho: botão → GET /logout → 302 para /login/.
		const logout = page.waitForResponse((r) => new URL(r.url()).pathname === '/logout');
		await page.getByRole('button', { name: /Sair/ }).click();
		const res = await logout;
		expect(res.status()).toBe(302);
		expect(res.headers()['location']).toBe('/login/');
	});

	test('SC-e04s09-P2-05 /login/ não fala de "Cloudflare Access" quando a borda é outra (F10)', async ({
		page
	}) => {
		await page.route('**/api/me', (r) => r.fulfill({ status: 401, body: '{}' }));
		await page.goto('/login/');
		await expect(page.getByText(/Cloudflare Access/)).toHaveCount(0);
	});
});
