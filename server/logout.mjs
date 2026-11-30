// Para onde o botão "Sair" manda o navegador (GET /logout → 302).
// Cada borda de login tem seu próprio logout:
//   Cloudflare Access   /cdn-cgi/access/logout (a borda intercepta a rota)
//   Tinyauth / proxy    LOGOUT_URL, ex.: https://auth.exemplo.com/logout
//   LOCAL_DEV           /login/ (sem borda)
// LOGOUT_URL sempre vence. Sem destino conhecido: null (o servidor responde 501).

/**
 * @param {Record<string, string | undefined>} env
 * @returns {string | null}
 */
export function logoutUrl(env) {
	const custom = env.LOGOUT_URL?.trim();
	if (custom) {
		const local = custom.startsWith('/') && !custom.startsWith('//');
		if (!local && !/^https?:\/\/[^/]/i.test(custom)) {
			throw new Error('LOGOUT_URL precisa ser http(s):// ou um caminho que começa com /');
		}
		return custom;
	}
	if (env.LOCAL_DEV === 'true') return '/login/';
	if (env.TRUST_PROXY_USER === 'true') return null;
	return '/cdn-cgi/access/logout';
}

/**
 * Qual borda de login está na frente (uma fonte só, a mesma do logout).
 * @param {Record<string, string | undefined>} env
 * @returns {'access' | 'proxy' | 'local'}
 */
export function edgeMode(env) {
	if (env.LOCAL_DEV === 'true') return 'local';
	if (env.TRUST_PROXY_USER === 'true') return 'proxy';
	return 'access';
}
