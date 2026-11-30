<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
</script>

<div style="max-width:720px;display:flex;flex-direction:column;gap:12px;padding:24px 0">
	<h1 style="font:600 28px 'Source Serif 4',serif;margin:0">
		{page.status === 404 ? 'Página não encontrada' : 'Algo deu errado'}
	</h1>
	<p style="margin:0;color:var(--mut)">
		{page.status === 404
			? 'Esse endereço não existe no Livro-caixa.'
			: 'Tente de novo em instantes.'}
	</p>
	<div>
		<button type="button" class="btn" onclick={() => goto('/hoje/')}>Voltar para Hoje</button>
	</div>
</div>
