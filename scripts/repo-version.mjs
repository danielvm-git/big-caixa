// Versão publicada do repo: tag git do big-release (ex. v2.1.4), não package.json.
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

/** @param {string[]} tags */
function highestSemver(tags) {
	const parsed = tags
		.map((t) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(t.trim()))
		.filter((m) => m !== null)
		.map((m) => ({
			raw: `${m[1]}.${m[2]}.${m[3]}`,
			nums: [Number(m[1]), Number(m[2]), Number(m[3])]
		}));
	if (parsed.length === 0) return null;
	parsed.sort((a, b) => b.nums[0] - a.nums[0] || b.nums[1] - a.nums[1] || b.nums[2] - a.nums[2]);
	return parsed[0].raw;
}

/** Lê tags direto de .git/ sem precisar do binário git (usado dentro do Docker build). */
function readGitTagFromFs() {
	const root = fileURLToPath(new URL('..', import.meta.url));
	const gitDir = join(root, '.git');
	if (!existsSync(gitDir)) return null;
	/** @type {string[]} */
	const tags = [];
	const tagsDir = join(gitDir, 'refs', 'tags');
	if (existsSync(tagsDir)) {
		for (const name of readdirSync(tagsDir)) tags.push(name);
	}
	const packed = join(gitDir, 'packed-refs');
	if (existsSync(packed)) {
		for (const line of readFileSync(packed, 'utf8').split('\n')) {
			const m = /\brefs\/tags\/(\S+)$/.exec(line.trim());
			if (m) tags.push(m[1]);
		}
	}
	return highestSemver(tags);
}

export function repoVersion() {
	if (process.env.APP_VERSION?.trim()) {
		return process.env.APP_VERSION.trim().replace(/^v/, '');
	}
	try {
		const tag = execSync('git describe --tags --abbrev=0', {
			stdio: ['ignore', 'pipe', 'ignore']
		})
			.toString()
			.trim();
		return tag.replace(/^v/, '');
	} catch {
		const fromFs = readGitTagFromFs();
		if (fromFs) return fromFs;
		const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
		return pkg.version;
	}
}
