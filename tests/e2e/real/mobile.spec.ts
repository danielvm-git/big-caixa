// e04s07 — celular (UAT 64). Projeto `celular` (viewport de iPhone 13).
import { expect, test } from '@playwright/test';
import { abrir } from './helpers';

for (const rota of ['/hoje/', '/compras/', '/devem/']) {
	test(`SC-e04s07-P3-01 ${rota} sem rolagem para o lado em 390 px (UAT 64)`, async ({ page }) => {
		await abrir(page, rota);
		const { scroll, largura } = await page.evaluate(() => ({
			scroll: document.documentElement.scrollWidth,
			largura: window.innerWidth
		}));
		expect(scroll).toBeLessThanOrEqual(largura);
	});
}
