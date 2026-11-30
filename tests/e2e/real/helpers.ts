import { expect, type Page } from '@playwright/test';

/** Mesma data de tests/fixtures/seed.ts (HOJE). Repetida aqui para o Playwright não importar node:sqlite. */
export const HOJE = new Date('2026-11-20T10:00:00-03:00');

/** Relógio do navegador no "hoje" do cenário, depois abre a rota e espera o boot. */
export async function abrir(page: Page, path = '/hoje/') {
	await page.clock.setFixedTime(HOJE);
	await page.goto(path);
	await pronto(page);
}

export async function pronto(page: Page) {
	await expect(page.getByText('Carregando…')).toHaveCount(0, { timeout: 5_000 });
	await expect(page.getByText('Livro-caixa', { exact: true })).toBeVisible();
}

export const menu = (page: Page, nome: string | RegExp) =>
	page.locator('aside').getByRole('button', { name: nome });

/** Textos de dinheiro visíveis que NÃO estão borrados (filter: blur no próprio nó ou num ancestral). */
export function dinheiroSemBlur(page: Page) {
	return page.evaluate(() => {
		const re = /(R\$|US\$|\$)\s?−?\d/;
		const out: string[] = [];
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const txt = n.textContent ?? '';
			if (!re.test(txt)) continue;
			if (/^\s*Câmbio ref:/.test(txt)) continue; // taxa de câmbio, não é valor do livro
			let el: Element | null = n.parentElement;
			if (!el || !(el as HTMLElement).offsetParent) continue;
			let borrado = false;
			while (el) {
				if (getComputedStyle(el).filter.includes('blur')) {
					borrado = true;
					break;
				}
				el = el.parentElement;
			}
			if (!borrado) out.push(txt.trim());
		}
		return out;
	});
}
