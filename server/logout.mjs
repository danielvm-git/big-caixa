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

/** @param {string} url */
export function isAbsoluteLogoutUrl(url) {
	return /^https?:\/\//i.test(url);
}

/**
 * Para onde voltar depois de encerrar a sessão na borda (só modo proxy).
 * @param {Record<string, string | undefined>} env
 */
export function logoutReturnUrl(env) {
	const custom = env.LOGOUT_RETURN_URL?.trim();
	if (custom) {
		if (!custom.startsWith('/') || custom.startsWith('//')) {
			throw new Error('LOGOUT_RETURN_URL precisa ser um caminho local que começa com /');
		}
		return custom;
	}
	return '/login/';
}

/**
 * Tinyauth encerra o cookie e redireciona para a própria tela de login.
 * Um iframe na mesma aba limpa a sessão e a página volta para a landing do app.
 * @param {string} clearUrl @param {string} landing
 */
export function proxyLogoutHtml(clearUrl, landing) {
	const frame = clearUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
	const land = JSON.stringify(landing);
	return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sair</title>
</head>
<body>
<p>Encerrando sessão…</p>
<iframe src="${frame}" title="logout" hidden></iframe>
<script>
setTimeout(function () { location.replace(${land}); }, 500);
</script>
</body>
</html>`;
}

/** @param {string} clearUrl */
export function proxyLogoutCsp(clearUrl) {
	const origin = new URL(clearUrl).origin;
	return [
		"default-src 'self'",
		`frame-src 'self' ${origin}`,
		"script-src 'self' 'unsafe-inline'",
		"style-src 'self' 'unsafe-inline'",
		"frame-ancestors 'none'"
	].join('; ');
}
