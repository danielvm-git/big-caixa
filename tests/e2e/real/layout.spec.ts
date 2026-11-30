// Casca no padrão do starter-node: header 64px e rodapé 52px fixos; só o canva rola.
import { expect, test } from '@playwright/test';
import { abrir } from './helpers';

test('casca: com o canva mais alto que a janela, só o .canvas rola; topbar 64px e pagefoot 52px', async ({
	page
}) => {
	await page.setViewportSize({ width: 1100, height: 420 });
	await abrir(page, '/compras/');
	const m = await page.evaluate(() => {
		const canvas = document.querySelector('.canvas') as HTMLElement;
		const top = document.querySelector('.topbar') as HTMLElement;
		const foot = document.querySelector('.pagefoot') as HTMLElement;
		const antes = top.getBoundingClientRect().top;
		canvas.scrollTop = 200;
		return {
			canvasRola: canvas.scrollHeight > canvas.clientHeight,
			canvasScrollTop: canvas.scrollTop,
			docRola: document.documentElement.scrollHeight > window.innerHeight,
			docLargura: document.documentElement.scrollWidth <= window.innerWidth,
			topH: top.getBoundingClientRect().height,
			footH: foot.getBoundingClientRect().height,
			topY: top.getBoundingClientRect().top - antes,
			footBottom: window.innerHeight - foot.getBoundingClientRect().bottom
		};
	});
	expect(m.canvasRola).toBe(true);
	expect(m.canvasScrollTop).toBeGreaterThan(0);
	expect(m.docRola).toBe(false);
	expect(m.docLargura).toBe(true);
	expect(m.topH).toBe(64);
	expect(m.footH).toBe(52);
	expect(m.topY).toBe(0);
	expect(m.footBottom).toBe(0);
});
