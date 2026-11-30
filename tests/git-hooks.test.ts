// .githooks/prepare-commit-msg: tira rodapés de IA e mantém o resto da mensagem.
// Antes, o `> "$tmp"` valia só para o `true` do `|| true`: o arquivo ficava vazio e
// o hook guardava só o assunto, apagando o corpo de todo commit.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const HOOK = resolve(__dirname, '../.githooks/prepare-commit-msg');

function run(msg: string, source = 'message'): string {
	const file = join(mkdtempSync(join(tmpdir(), 'hook-')), 'COMMIT_EDITMSG');
	writeFileSync(file, msg);
	execFileSync('bash', [HOOK, file, source]);
	return readFileSync(file, 'utf8');
}

describe('prepare-commit-msg', () => {
	it('mantém o corpo e tira só os rodapés de IA', () => {
		const out = run(
			'fix(x): assunto\n\nCorpo que explica o porquê.\n\nCo-Authored-By: Bot <b@x>\nGenerated with Claude Code\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n'
		);
		expect(out).toContain('fix(x): assunto');
		expect(out).toContain('Corpo que explica o porquê.');
		expect(out).not.toMatch(/co-authored-by/i);
		expect(out).not.toMatch(/generated with/i);
	});

	it('mensagem sem rodapé sai igual', () => {
		const msg = 'feat(y): algo\n\nLinha 1\nLinha 2\n';
		expect(run(msg)).toBe(msg);
	});

	it('só assunto + rodapé: fica o assunto', () => {
		expect(run('fix(z): só isso\nCo-authored-by: a <a@a>\n').trim()).toBe('fix(z): só isso');
	});

	it('não mexe em commits de outras origens (ex.: template)', () => {
		const msg = 'x\n\nCo-Authored-By: a <a@a>\n';
		expect(run(msg, 'template')).toBe(msg);
	});
});
