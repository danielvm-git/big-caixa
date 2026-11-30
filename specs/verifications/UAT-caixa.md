---
status: testing
scope: app inteiro (23 rotas, 4 gravações no banco)
source: código em main (d45f595) — server/, src/routes/, src/lib/livro/
started: 2026-11-30
updated: 2026-11-30
---

# UAT — Livro-caixa

Plano de teste manual para uma pessoa só, no formato do `verify-work` do GSD
(versão conversacional de jan/2026): **mostrar o que deveria acontecer e perguntar
se a realidade bate.**

## Como rodar

Uma sessão do Claude lê este arquivo e conduz o teste:

1. Mostra **um teste por vez**, assim:

   ```
   ## Teste 12: Fechar o painel com Esc
   **Onde:** /compras/, com o painel de uma compra aberto
   **Faça:** aperte Esc
   **Esperado:** o painel lateral some; a lista continua no mesmo lugar.

   Bate com o que você vê?
   ```

2. Lê a resposta em texto livre:
   - `y`, `ok`, `sim`, `next` ou Enter vazio → **pass**
   - `skip`, `n/a`, `não dá agora` → **skipped** (guarda o motivo)
   - qualquer outra coisa → **issue**, com o texto **literal** em `reported:`

3. **Nunca pergunta a gravidade.** Deduz:

   | O usuário diz                                     | Gravidade |
   | ------------------------------------------------- | --------- |
   | trava, erro, tela branca, não carrega, perdi dado | blocker   |
   | não funciona, nada acontece, errado, sumiu        | major     |
   | funciona mas…, lento, estranho, pequeno           | minor     |
   | cor, espaço, alinhamento, fonte, "feio"           | cosmetic  |

   Na dúvida, **major**. O usuário corrige se quiser.

4. **Grava este arquivo depois de cada resposta**: o `result` do teste, a seção
   `Atual`, o `Resumo` e (se houver issue) uma linha em `Issues`. Se o contexto
   cair (`/clear`), a próxima sessão retoma do primeiro `result: [pending]`.

5. No fim: `status: complete`, commit
   `test(uat): caixa — N pass, N issues`, e as issues viram bugs
   (`investigate-bug` / `fix-bug`).

Testes marcados com **⚠ grava** escrevem no SQLite. Rode esses **só no ambiente
local**, nunca em `caixa.danielvm.net`.

## Antes de começar

- [ ] `npm ci` feito
- [ ] `local/caixa.db` tem uma **cópia dos dados reais** (restaurada do Litestream).
      Com o banco vazio quase todas as telas mostram só o estado vazio, e os testes
      perdem o sentido.
- [ ] `bash run_local.sh` rodando (API na 8787, site em http://localhost:5173)
- [ ] Navegador com a janela larga (≥ 1280 px). O teste do celular vem por último.

## Atual

<!-- SOBRESCREVER a cada troca de teste -->

number: 1
name: O app abre direto em Hoje
where: navegador
action: abra http://localhost:5173/
expected: |
"Carregando…" aparece por um instante e o endereço vira /hoje/. A barra
lateral mostra "Livro-caixa" e cinco grupos: Hoje, Entender,
Vida & Compromissos, Nossa casa, Operação.
awaiting: resposta do usuário

## Testes

### A. Entrada e casca do app

### 1. O app abre direto em Hoje

where: navegador
action: abra http://localhost:5173/
expected: "Carregando…" aparece por um instante e o endereço vira `/hoje/`. A barra lateral mostra "Livro-caixa" e cinco grupos: Hoje, Entender, Vida & Compromissos, Nossa casa, Operação.
result: [pending]

### 2. O grupo ativo abre os seus itens

where: /hoje/
action: clique em **Entender** na barra lateral
expected: vai para "Visão geral do ano" (`/visao/`). Embaixo de Entender aparecem 5 itens: Visão geral do ano, Fluxo de caixa, Mês e categorias, Compras e lançamentos, Entradas contábeis. O item atual fica em negrito. Os outros grupos ficam fechados.
result: [pending]

### 3. Migalha de pão no topo

where: /visao/
action: olhe o canto esquerdo do cabeçalho
expected: aparece "Entender › Visão geral do ano". Troque para Fluxo de caixa: a migalha vira "Entender › Fluxo de caixa".
result: [pending]

### 4. Endereço direto e botão voltar do navegador

where: navegador
action: digite http://localhost:5173/devem/ e aperte Enter; depois use o voltar do navegador
expected: abre direto em "Quem deve a quem", com "Nossa casa" aberto na barra lateral. O voltar leva à tela anterior, e a barra lateral acompanha.
result: [pending]

### 5. Recarregar a página mantém a tela

where: /mes/
action: aperte F5 (ou ⌘R)
expected: depois de "Carregando…", você continua em "Mês e categorias", e não em Hoje.
result: [pending]

### 6. Rota que não existe

where: navegador
action: abra http://localhost:5173/naoexiste/
expected: uma página de "não encontrado", ou volta para Hoje. **Não** pode ficar em branco nem em "Carregando…" para sempre.
result: [pending]

### B. Contexto do livro (período, escopo, base)

### 7. A barra de contexto só aparece nas telas do livro

where: /hoje/, depois /pessoas/
action: compare o cabeçalho das duas telas
expected: em Hoje aparecem os três botões de contexto (período, escopo, base) e, logo abaixo, a linha "Mostrando: …" com três etiquetas. Em Pessoas, nenhum dos dois aparece.
result: [pending]

### 8. Trocar o período

where: /hoje/
action: clique no botão do período três vezes seguidas
expected: ele passa por: mês atual (ex.: "Novembro 2026") → mês anterior ("Outubro 2026") → "Ano 2026" → volta ao mês atual. Os números de Hoje mudam junto, e a etiqueta em "Mostrando:" acompanha.
result: [pending]

### 9. Trocar o escopo

where: /hoje/
action: clique no botão do escopo quatro vezes
expected: "Casa, pessoal e família" → "Casa" → "Pessoal" → "Família" → volta ao começo. O total de "Custo de vida até agora" muda conforme o escopo. Em "Casa", o valor é menor ou igual ao de "Casa, pessoal e família".
result: [pending]

### 10. Caixa × Competência

where: /mes/
action: clique no botão da base
expected: alterna entre "Caixa" e "Competência". Num mês com compras parceladas, pelo menos um valor de categoria muda.
result: [pending]

### 11. O contexto vale para todas as telas do livro

where: /hoje/ com o período em "Outubro"
action: vá para Mês e categorias
expected: Mês continua em Outubro, sem voltar ao mês atual.
result: [pending]

### C. Ferramentas do cabeçalho

### 12. Busca rápida (⌘K)

where: qualquer tela
action: aperte ⌘K (ou Ctrl+K), digite "regr"
expected: abre uma caixa de busca com o cursor já no campo. A lista filtra enquanto você digita e mostra no máximo 9 itens, com a etiqueta do tipo à esquerda (ex.: TELA). "Regras" aparece.
result: [pending]

### 13. Ir pela busca

where: busca aberta com "regr"
action: clique em "Regras"
expected: a busca fecha e você está em `/regras/`, com "Operação" aberto na barra lateral.
result: [pending]

### 14. Esc fecha a busca

where: busca aberta
action: aperte Esc; depois abra de novo e clique fora da caixa
expected: as duas formas fecham a busca. Ao reabrir, o campo vem vazio.
result: [pending]

### 15. Modo privacidade

where: /hoje/
action: clique no botão do olho (título "Modo privacidade")
expected: o botão fica amarelo, e **todos** os valores em R$ da tela ficam borrados (total do mês, projeção, a receber, cartões de escopo). Navegue por Mês, Compras, Quem deve a quem, Entradas e Assinaturas de IA: nenhum valor aparece legível. Clique de novo: tudo volta.
result: [pending]

### 16. Tema claro/escuro

where: qualquer tela
action: clique no botão do sol/lua
expected: o app inteiro troca de tema, incluindo barra lateral, cabeçalho e cartões. O texto continua legível nos dois temas. Navegue para outra tela: o tema é mantido.
result: [pending]

### D. Hoje

### 17. Saudação e manchete

where: /hoje/
action: leia o topo
expected: "Bom dia / Boa tarde / Boa noite, Daniel" (conforme a hora) e a data de hoje. A manchete fala do mês **real** do livro, e não de "Novembro está 6% acima…" do protótipo.
result: [pending]

### 18. Custo de vida até agora

where: /hoje/
action: recarregue e olhe o número grande
expected: o número "conta" de 0 até o total em menos de 1 segundo. A barra laranja tem uma marca preta fina (a referência do período). O total confere com a soma do mês em Mês e categorias, no mesmo escopo.
result: [pending]

### 19. Cartões sem dado de exemplo

where: /hoje/
action: procure os valores "R$ 4.812", "R$ 1.150", "R$ 214" e o texto "(5 dias)"
expected: com o livro real carregado, **nenhum** desses valores fixos do protótipo aparece. Tudo o que está na tela vem do livro.
result: [pending]

### 20. A receber

where: /hoje/
action: olhe o cartão "Quem deve a quem" e clique em "Ver todas as contas →"
expected: mostra "A receber:" com um valor igual ao "Saldo em Aberto (A Receber)" da tela Quem deve a quem. O botão leva para `/devem/`.
result: [pending]

### 21. Atalhos de Hoje

where: /hoje/
action: clique em "Precisa de você"; volte; clique no botão de fechar o mês
expected: "Precisa de você" leva a Pendências. O botão de fechamento abre a tela cheia do fechamento (teste 57).
result: [pending]

### E. Entender

### 22. Visão geral do ano: perspectivas

where: /visao/
action: clique em cada perspectiva (Pessoal, Casa, Consolidado)
expected: a perspectiva escolhida fica destacada e a tabela de categorias muda. O total do Consolidado é ≥ que o de cada uma das outras.
result: [pending]

### 23. Visão geral: expandir e recolher divisões

where: /visao/
action: clique em ▶ (recolher tudo), depois em ▼ (expandir tudo), depois em uma divisão só
expected: ▶ deixa só as linhas das divisões COICOP. ▼ mostra todas as categorias com "↳". Clicar numa divisão abre ou fecha só aquela.
result: [pending]

### 24. Fluxo de caixa

where: /fluxo/
action: olhe "Para onde foi o dinheiro" e clique em um dos nós
expected: o diagrama mostra entradas à esquerda e destinos à direita, e as larguras são proporcionais aos valores. Clicar num nó de categoria leva às compras ou ao mês daquela categoria. O botão de modo simples alterna entre o diagrama e uma lista.
result: [pending]

### 25. Mês e categorias: lista e detalhe

where: /mes/
action: troque o mês nos botões do topo; depois clique numa categoria
expected: o botão do mês escolhido fica destacado. A tabela mostra Categoria, Valor, % do total, variação contra o mês anterior e uma mini-barra de 12 meses. Clicar numa categoria abre, à direita, o detalhe com barras, "Maiores lojas" e "Para quem foi o dinheiro", sem "Rafael" nem nomes do protótipo.
result: [pending]

### 26. Mês → compras da categoria

where: /mes/, com o detalhe de uma categoria aberto
action: clique em "Ver as compras de {categoria} →"
expected: vai para Compras **filtrado** por essa categoria. Em "Mostrando:" aparece uma etiqueta amarela com o filtro e um ×. Clicar no × tira o filtro.
result: [pending]

### 27. Compras: abas e filtros rápidos

where: /compras/
action: alterne "Compras" e "Lançamentos"; depois clique em "Sem classificação", "Assinaturas", "Parceladas" e "Extraordinárias"
expected: a aba ativa fica amarela. Cada filtro rápido liga e desliga com um clique e só deixa as linhas daquele tipo (ex.: em Parceladas, toda linha tem parcela diferente de 1/1).
result: [pending]

### 28. Compras: teclado

where: /compras/, sem clicar em nada antes
action: aperte ↓ três vezes, ↑ uma vez, depois Enter
expected: uma linha fica destacada e desce/sobe com as setas. Enter abre o painel lateral "Compra" com a linha destacada (a 3ª).
result: [pending]

### 29. Painel da compra

where: /compras/, painel aberto
action: leia o painel
expected: mostra Data, Conta, Categoria (um chip), Escopo, Origem e Para quem. A conta é a real da compra, e não sempre "Itaú Visa · fatura out/26".
result: [pending]

### 30. Esc fecha o painel

where: /compras/, painel aberto
action: aperte Esc
expected: o painel some e a lista fica onde estava.
result: [pending]

### 31. Reclassificar uma compra (manual)

where: /compras/, painel aberto
action: clique no chip da categoria e escolha outra
expected: aparece o toast "{loja} agora é {categoria} (manual, vence as regras)" com "Desfazer", e a linha ganha o cadeado de edição manual. **Recarregue a página:** a categoria nova continua lá.
result: [pending]

### 32. Classificar em lote

where: /compras/
action: marque 2 linhas e escolha uma categoria em "Classificar como…"
expected: o toast diz "2 compras classificadas como {categoria}" e tem "Desfazer". Clicar em Desfazer devolve as duas categorias antigas. Refaça sem desfazer e recarregue: a classificação continua.
result: [pending]

### 33. Ações do painel

where: /compras/, painel de uma compra aberto
action: clique, um de cada vez, em "Criar regra a partir desta compra", "Marcar como extraordinária" e "Isto é empréstimo / ajuda / racha"
expected: "Criar regra" mostra o toast "Regra criada: {loja} → {categoria}", e a regra aparece em /regras/. "Extraordinária" mostra um toast, e a compra passa a aparecer no filtro Extraordinárias. "Empréstimo / ajuda / racha" abre um formulário para registrar o vínculo com uma pessoa.
result: [pending]

### 34. Compras de outro período

where: /compras/
action: troque o período para um mês sem compras
expected: aparece "Sem dados nesse período" com o botão "Tentar de novo". Volte ao mês atual: a lista volta.
result: [pending]

### 35. Entradas contábeis: matriz

where: /entradas/
action: olhe a tabela
expected: as linhas são "Entradas tipo" por origem e as colunas são meses, com Total e Média. A linha "Total do mês" bate com a soma da coluna. Células que precisam de revisão aparecem marcadas com "revisar".
result: [pending]

### 36. Entradas: inspecionar uma célula

where: /entradas/
action: clique num valor maior que zero
expected: abre uma gaveta à direita com os lançamentos daquela célula. O campo "Filtrar lançamentos…" filtra enquanto você digita. O ✕, o Esc e um clique fora fecham a gaveta.
result: [pending]

### 37. ⚠ grava — Reclassificar uma entrada

where: /entradas/, gaveta aberta em "A classificar"
action: troque o tipo de um lançamento no seletor
expected: aparece 'Classificado como "{tipo}"' por cerca de 3 s. A matriz atualiza sozinha, e o valor sai de "A classificar" e entra no tipo novo. Recarregue: continua lá.
result: [pending]

### F. Vida & Compromissos

### 38. Viagens e férias: calendário do ano

where: /viagens/
action: troque o ano no seletor e clique em "Atualizar"
expected: o título vira "{ano}: o ano em tempo e estrada". O calendário mostra Férias, Viagem Pessoal e Viagem Corporativa com cores diferentes, e passar o mouse mostra as datas. Há a seção "Períodos Aquisitivos de Férias (CLT)".
result: [pending]

### 39. Viagem: detalhe

where: /viagens/
action: clique numa viagem
expected: mostra Período, "Custo Pessoal no Livro" e "Compras Vinculadas", além da tabela "Despesas & Lançamentos da Viagem" (Data, Loja, Descrição, Valor). Numa viagem corporativa, o custo pessoal é zero ou só o que você pagou.
result: [pending]

### 40. Assinaturas & IA: resumo e abas

where: /ia/
action: olhe os 4 cartões do topo; troque as abas; busque "claude"
expected: aparecem os cartões Compromisso Fixo Mensal, Créditos Pré-Pagos, Consumo no Mês e Próxima Renovação. As abas filtram os provedores. A busca filtra serviços e a "Tabela Comparativa de Preços por 1M de Tokens".
result: [pending]

### 41. ⚠ grava — Editar uma assinatura

where: /ia/
action: abra a edição de um provedor, mude "Gasto no Mês Atual" e salve
expected: o modal fecha e o cartão mostra o valor novo. Recarregue: continua lá. "Cancelar", Esc e o ✕ fecham sem gravar.
result: [pending]

### 42. ⚠ grava — Editar só um campo

where: /ia/, modal de edição aberto
action: **apague** o campo "Saldo de Créditos" (deixe vazio), mude só a data de renovação e salve
expected: a data muda e o saldo **continua o que era antes**. Campo vazio quer dizer "não mexer", e não "zerar".
result: [pending]

### 43. 50/30/20 e metas

where: /metas/
action: troque o período (mês ↔ ano)
expected: as três barras Necessidade / Desejo / Futuro somam cerca de 100% e mudam com o período. As categorias "Não classificado" e "Cartão sem detalhe" não entram em nenhum bloco.
result: [pending]

### 44. Ano e projeção

where: procure "Ano" na busca ⌘K; se não achar, abra http://localhost:5173/ano/
action: olhe o gráfico e mexa no controle "Cortar X% de Restaurantes"
expected: as barras mostram "■ Real" até o mês atual e "▨ Projeção" depois, com a linha "— Ritmo normal". Mover o controle muda na hora a economia por mês e por ano, mostrada ao lado.
result: [pending]

### G. Nossa casa

### 45. Pessoas por círculo

where: /pessoas/
action: olhe a lista
expected: as pessoas aparecem agrupadas por círculo, com o nome em negrito e a relação ao lado. Os nomes batem com o cadastro (Daniel, Mariana, Olivia, Lilian, Sônia, Thiago…).
result: [pending]

### 46. ⚠ grava — Adicionar pessoa

where: /pessoas/
action: clique em "Adicionar pessoa", digite "Teste UAT" e clique em "Colocar no mapa"
expected: o modal fecha, aparece o toast "Pessoa registrada no livro" e "Teste UAT" aparece no círculo Família sem recarregar. Também testar: com o campo vazio, ou não deixa salvar, ou avisa (**não** pode criar "Nova pessoa" escondido). "Cancelar" fecha sem gravar.
result: [pending]

### 47. Detalhe de uma pessoa

where: /pessoas/
action: clique em uma pessoa
expected: abre a ficha dela, com nome, relação, apelidos e o que ela tem no livro (compras, vínculos). Há um botão "← Pessoas" que volta para a lista.
result: [pending]

### 48. Mapa da casa

where: /mapa/
action: olhe o mapa; se estiver vazio, clique para montar a casa e siga os 3 passos
expected: os pinos mostram os lugares cadastrados. No assistente aparecem "Passo 1 de 3 · Quem mora na casa", depois "Lugares da rotina", depois "Como aparecem no extrato", e no fim "Concluir". Depois de concluir, o que você montou continua lá ao recarregar.
result: [pending]

### 49. Custo e pagamentos da casa

where: /custo/
action: troque o período
expected: a tabela Categoria / Recorrente / Total muda com o período, e o rótulo do período aparece no canto direito do título.
result: [pending]

### 50. Quem deve a quem: carteira

where: /devem/
action: olhe os 4 cartões; troque o filtro de status
expected: Total Concedido − Já Devolvido = Saldo em Aberto, conferível de cabeça. O filtro de status reduz a lista de vínculos. "Recarregar dados" recarrega sem mudar os números.
result: [pending]

### 51. Quem deve a quem: detalhe

where: /devem/
action: clique num vínculo
expected: mostra Original, Já Pago e Saldo Devedor, e a tabela de amortizações (Data, Contraparte, Memo, Valor) com "Total Devolvido:" no rodapé, igual a Já Pago.
result: [pending]

### H. Operação

### 52. Pendências

where: /pendencias/
action: olhe a tela
expected: ou aparece "Tudo classificado", ou um resumo com o número de compras por tipo de pendência. O total bate com o filtro "Sem classificação" em Compras.
result: [pending]

### 53. Importar

where: /importar/
action: leia a tela
expected: explica que a importação é feita com `python3 -m livrocaixa import` e mostra o histórico de importação real (arquivo, data, linhas). **Não** mostra "Solte aqui" nem "R$ 8.214,60" do protótipo.
result: [pending]

### 54. Regras: testar uma loja

where: /regras/
action: digite "Uber Trip" no campo de teste
expected: abaixo aparece qual regra casa e a categoria (ou "Nenhuma regra casa"). As setas ↑/↓ mudam a ordem de uma regra.
result: [pending]

### 55. Referência ONU (COICOP)

where: /referencia/
action: abra e feche duas divisões
expected: título "Referência ONU · COICOP 2018". Cada divisão (01 Alimentos… até 13 e X) abre e mostra as categorias do livro ligadas a ela.
result: [pending]

### I. Fechamento do mês

### 56. Botão de fechar o mês

where: barra lateral
action: leia o botão tracejado no rodapé
expected: diz "Fechar {mês anterior}" (ex.: em novembro, "Fechar outubro").
result: [pending]

### 57. Tela de fechamento

where: qualquer tela
action: clique em "Fechar {mês}"
expected: abre em tela cheia, com barra de progresso e "Passo 1 de 6". Mostra o resumo do mês real (sem "Outubro fechado / Moradia subiu 4%" do protótipo). "Sair do fechamento" e "Fechar" voltam para onde você estava.
result: [pending]

### 58. Endereço /fechamento/

where: navegador
action: abra http://localhost:5173/fechamento/
expected: abre direto a tela cheia do fechamento, como no teste 57.
result: [pending]

### J. Conta e sessão

### 59. Conta e ajustes

where: clique no círculo "R" no canto superior direito
expected: vai para "Conta e ajustes", com Perfil (nome e e-mail logado) e Pessoas da casa. Os botões "Tema: claro/escuro" e de privacidade fazem o mesmo que os botões do cabeçalho.
result: [pending]

### 60. Sessão expirada

where: /conta/
action: clique em "Simular sessão expirada", depois em "Entrar de novo"
expected: um aviso cobre a tela: "Sua sessão terminou · Nada do que você fez se perdeu". "Entrar de novo" fecha o aviso, e você continua na mesma tela com o mesmo estado.
result: [pending]

### 61. Sair

where: /conta/
action: clique em sair
expected: localmente, volta para `/login/`. (Em produção, vai para a tela de logout do Cloudflare Access.)
result: [pending]

### K. Estados de erro

### 62. API fora do ar

where: qualquer tela
action: pare só o servidor da API (porta 8787) e recarregue a página
expected: a página **não** fica presa em "Carregando…". Cada tela mostra um estado de erro com "Tentar de novo". Suba a API de novo e clique em "Tentar de novo": os dados voltam.
result: [pending]

### 63. Escrita falha

where: /pessoas/, com a API parada
action: tente "Adicionar pessoa"
expected: aparece o toast "Não foi possível gravar agora". O modal continua aberto, com o nome digitado.
result: [pending]

### L. Celular e produção

### 64. Tela estreita

where: DevTools → modo dispositivo, 390 px de largura
action: navegue por Hoje, Compras e Quem deve a quem
expected: dá para usar sem rolar para o lado. A barra lateral recolhe ou vira um menu, e os valores não se sobrepõem.
result: [pending]

### 65. Produção — só leitura

where: https://caixa.danielvm.net
action: entre pelo Cloudflare Access e abra Hoje, Mês, Compras e Quem deve a quem
expected: o login do Access aparece uma vez. Os números batem com os do ambiente local (se a cópia for recente). Em Conta aparece o seu e-mail real. **Não grave nada aqui.**
result: [pending]

## Resumo

total: 65
passed: 0
issues: 0
pending: 65
skipped: 0

## Issues

<!-- APPEND: - UAT-NNN: resumo (gravidade) — Teste N -->

[nenhuma ainda]

---

## Anexo: o que a leitura do código já indica

Isto **não** substitui o teste. É para conferir depois, sem enviesar quem testa.
Rode os testes acima antes de ler esta lista.

| Teste      | O que o código faz hoje                                                                                                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 31, 32     | A troca de categoria em Compras muda só o estado na memória (`book.svelte.ts` `pick`/`bulkCat`); não há `op` de escrita para compras. Ao recarregar, a mudança deve sumir.                         |
| 33         | "Criar regra" e "Extraordinária" também só mudam a memória. "Isto é empréstimo / ajuda / racha" muda `modalLm`, mas nenhum componente desenha esse modal: provavelmente nada acontece.             |
| 42         | `handleSaveEdit` envia `Number('')` = 0, e o `coalesce` do servidor só protege `null`, não 0. Campo vazio deve zerar o saldo.                                                                      |
| 46         | Com o nome vazio, grava "Nova pessoa" (`saveNovaPessoa`).                                                                                                                                          |
| 47         | `/pessoa/` mostra só o texto fixo "Pessoa — shell LivroApp." A ficha que existe em `LivroApp` não é desenhada porque a rota sempre tem `children`.                                                 |
| 44, 48, 56 | `/ano/` não está no menu nem na busca ⌘K (a busca só lista as telas do menu); só abre pelo endereço. O "Concluir" do assistente da casa só mostra o toast "Casa montada no livro"; não grava nada. |
| 57         | Com o livro real, o fechamento só tem o passo de resumo; "Passo 1 de 6" e os botões Continuar/Voltar só existem no protótipo.                                                                      |
| 8          | Em janeiro, "mês anterior" usa `Math.max(1, mês − 1)` e repete Janeiro em vez de ir para Dezembro do ano anterior.                                                                                 |
| 10         | O botão Caixa/Competência só troca o rótulo: nenhum cálculo lê `s.base` (`book.svelte.ts:1711-1714`).                                                                                              |
| 11         | Na rota `mes`, `chavesAtivas()` usa `state.mes` e ignora o período escolhido no contexto (`book.svelte.ts:349-351`).                                                                               |
| 29         | A conta do painel é fixa: `'Itaú Visa · fatura out/26'` ou `'Itaú Conta'`.                                                                                                                         |
| 6          | O servidor manda qualquer rota sem extensão para `200.html`; a rota desconhecida cai no layout sem tela correspondente.                                                                            |
