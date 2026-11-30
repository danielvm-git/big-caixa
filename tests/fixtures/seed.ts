// Cenários de dados para os testes do UAT (specs/tech-architecture/e04-TEST_PLAN_LATEST.md).
// Tudo inventado: nenhum valor, loja ou e-mail real. Os nomes das pessoas são os rótulos
// que já estão em src/lib/livro/catalog.ts.
//
// Uma fonte só para todos os níveis: U/S usam `ledgerFrom(db)`, A usa o banco direto, E
// sobe o servidor em cima do mesmo arquivo. Assim todos veem os mesmos números.
import type { DatabaseSync } from 'node:sqlite';
import { openDb } from '../../server/db.mjs';
import { rows } from '../../server/leitura.mjs';

export type Cenario = 'base' | 'vazio';

/** Mês "de hoje" dos cenários. O e2e fixa o relógio do navegador nesta data. */
export const HOJE = new Date('2026-11-20T10:00:00-03:00');
export const ANO = 2026;
export const MES = 11;

const REFERENCIAS = `
INSERT INTO ref_bloco (id, nome, nome_en, meta_pct, tipo_meta) VALUES
  ('necessidade', 'Necessidades', 'Needs', 50, 'teto'),
  ('desejo', 'Desejos', 'Wants', 30, 'teto'),
  ('futuro', 'Futuro', 'Future', 20, 'piso');
INSERT INTO ref_coicop (codigo, nivel, nome_en, nome_pt, origem) VALUES
  ('01', 'divisao', 'Food', 'Alimentos e bebidas não alcoólicas', 'coicop'),
  ('11', 'divisao', 'Restaurants', 'Restaurantes e hospedagem', 'coicop'),
  ('09', 'divisao', 'Recreation', 'Recreação, esporte e cultura', 'coicop');
INSERT INTO ref_coicop (codigo, nivel, nome_en, nome_pt, origem, codigo_pai) VALUES
  ('01.1', 'grupo', 'Food', 'Alimentos', 'coicop', '01'),
  ('11.1', 'grupo', 'Food service', 'Restaurantes', 'coicop', '11'),
  ('11.2', 'grupo', 'Accommodation', 'Hospedagem', 'coicop', '11'),
  ('09.6', 'grupo', 'Packages', 'Pacotes', 'coicop', '09');
INSERT INTO dim_conta (id, nome, instituicao, tipo, escopo_padrao) VALUES
  ('bb_conjunta', 'BB Conjunta', 'Banco do Brasil', 'corrente', 'casa'),
  ('itau_cc', 'Itaú Conta', 'Itaú', 'corrente', 'pessoal');
INSERT INTO dim_categoria (id, nome, grupo, bloco, coicop_codigo, ordem) VALUES
  ('mercado', 'Supermercado e feira', 'despesa', 'necessidade', '01.1', 10),
  ('restaurantes', 'Restaurantes, bares e delivery', 'despesa', 'desejo', '11.1', 20),
  ('streaming', 'Streaming e assinaturas', 'despesa', 'desejo', '09.6', 30),
  ('viagens', 'Viagens e hospedagem', 'despesa', 'desejo', '11.2', 40),
  ('ajuda_familiar', 'Ajuda a familiares', 'despesa', 'necessidade', NULL, 50),
  ('transporte_passageiros', 'Aplicativos, ônibus e passagens', 'despesa', 'desejo', NULL, 60),
  ('aporte', 'Aporte em investimento', 'investimento', 'futuro', NULL, 70),
  ('pets', 'Pets e jardim', 'despesa', 'desejo', NULL, 80),
  ('outros', 'Não classificado', 'despesa', NULL, NULL, 90),
  ('4.1.001', 'Salário', 'receita', NULL, NULL, 100),
  ('4.1.009', 'Outras entradas', 'receita', NULL, NULL, 109);
`;

const BASE = `
INSERT INTO dim_pessoa (id, nome, relacao, circulo) VALUES
  ('daniel', 'Daniel', 'eu', 'Casa'),
  ('mariana', 'Mariana', 'esposa', 'Casa'),
  ('olivia', 'Olivia', 'filha', 'Casa'),
  ('lilian', 'Lilian', 'mãe', 'Família'),
  ('thiago', 'Thiago', 'irmão', 'Família'),
  ('sonia', 'Sônia', 'empregada', 'Trabalho');
INSERT INTO dim_pessoa_alias (pessoa_id, alias) VALUES ('thiago', 'Thi');
INSERT INTO dim_lugar (id, nome, tipo) VALUES ('l-mercado', 'Mercado do bairro', 'mercado');

INSERT INTO regra_categorizacao (id, prioridade, padrao_regex, categoria_id) VALUES
  ('r-mercado', 10, 'MERCADO', 'mercado'),
  ('r-uber', 20, 'UBER', 'transporte_passageiros'),
  ('r-rest', 30, 'RESTAURANTE', 'restaurantes'),
  ('r-stream', 40, 'STREAM', 'streaming');

INSERT INTO importacao (id, fonte, arquivo, arquivo_sha256, importado_em, linhas_lidas, linhas_novas) VALUES
  (1, 'itau', 'extrato-itau-2026-11.csv', 'sha-teste-1', '2026-11-18 09:00:00', 40, 12);

-- Despesas (valor negativo). Ids 1-19.
INSERT INTO fato_lancamento
  (id, hash_dedup, data_caixa, data_competencia, valor_centavos, conta_id, descricao_original,
   tipo, escopo, categoria_id, regra_id, extraordinario, parcela_n, parcela_total, importacao_id)
VALUES
  (1,  'h1',  '2026-11-03', '2026-11-03', -45000,  'bb_conjunta', 'MERCADO EXEMPLO',        'despesa', 'casa',    'mercado',      'r-mercado', 0, NULL, NULL, 1),
  (2,  'h2',  '2026-11-08', '2026-11-08', -12000,  'itau_cc',     'RESTAURANTE EXEMPLO',    'despesa', 'pessoal', 'restaurantes', 'r-rest',    0, NULL, NULL, 1),
  (3,  'h3',  '2026-11-10', '2026-11-10', -5590,   'itau_cc',     'STREAM EXEMPLO',         'despesa', 'pessoal', 'streaming',    'r-stream',  0, NULL, NULL, 1),
  (4,  'h4',  '2026-11-11', '2026-11-11', -8000,   'bb_conjunta', 'LOJA MISTERIOSA',        'despesa', 'casa',    'outros',       NULL,        0, NULL, NULL, 1),
  (5,  'h5',  '2026-11-02', '2026-11-02', -150000, 'itau_cc',     'HOTEL SERRA EXEMPLO',    'despesa', 'pessoal', 'viagens',      NULL,        1, NULL, NULL, 1),
  (6,  'h6',  '2026-11-15', '2026-10-15', -10000,  'itau_cc',     'LOJA PARCELADA 2/3',     'despesa', 'casa',    'mercado',      'r-mercado', 0, 2,    3,    1),
  (7,  'h7',  '2026-10-04', '2026-10-04', -40000,  'bb_conjunta', 'MERCADO EXEMPLO',        'despesa', 'casa',    'mercado',      'r-mercado', 0, NULL, NULL, NULL),
  (8,  'h8',  '2026-10-09', '2026-10-09', -20000,  'itau_cc',     'RESTAURANTE EXEMPLO',    'despesa', 'pessoal', 'restaurantes', 'r-rest',    0, NULL, NULL, NULL),
  (9,  'h9',  '2026-10-20', '2026-10-20', -30000,  'itau_cc',     'PIX AJUDA FAMILIA',      'despesa', 'familia', 'ajuda_familiar', NULL,      0, NULL, NULL, NULL),
  (10, 'h10', '2026-10-15', '2026-10-15', -10000,  'itau_cc',     'LOJA PARCELADA 1/3',     'despesa', 'casa',    'mercado',      'r-mercado', 0, 1,    3,    NULL),
  (11, 'h11', '2026-09-05', '2026-09-05', -38000,  'bb_conjunta', 'MERCADO EXEMPLO',        'despesa', 'casa',    'mercado',      'r-mercado', 0, NULL, NULL, NULL);

-- Receitas. Ids 20+.
INSERT INTO fato_lancamento
  (id, hash_dedup, data_caixa, data_competencia, valor_centavos, conta_id, descricao_original,
   tipo, escopo, categoria_id, regra_id)
VALUES
  (20, 'h20', '2026-11-05', '2026-11-05', 900000, 'bb_conjunta', 'SALARIO EMPRESA EXEMPLO', 'receita', 'casa',    '4.1.001', NULL),
  (21, 'h21', '2026-11-12', '2026-11-12', 25000,  'itau_cc',     'PIX RECEBIDO SEM NOME',   'receita', 'pessoal', '4.1.009', NULL),
  (22, 'h22', '2026-10-05', '2026-10-05', 900000, 'bb_conjunta', 'SALARIO EMPRESA EXEMPLO', 'receita', 'casa',    '4.1.001', NULL);

INSERT INTO compra (id, data, descricao, loja, conta_id, categoria_id, escopo, parcelas, parcelas_pagas,
                    valor_parcela_centavos, valor_total_centavos, valor_pago_centavos, titulo) VALUES
  ('c1', '2026-11-03', 'Compra do mês', 'Mercado Exemplo',     'bb_conjunta', 'mercado',      'casa',    1, 1, 45000,  45000,  45000,  'Compra do mês'),
  ('c2', '2026-11-08', 'Jantar',        'Restaurante Exemplo', 'itau_cc',     'restaurantes', 'pessoal', 1, 1, 12000,  12000,  12000,  'Jantar'),
  ('c3', '2026-10-15', 'Panela',        'Loja Parcelada',      'itau_cc',     'mercado',      'casa',    3, 2, 10000,  30000,  20000,  'Panela'),
  ('c4', '2026-11-11', 'Sem descrição', 'Loja Misteriosa',     'bb_conjunta', NULL,           'casa',    1, 1, 8000,   8000,   8000,   NULL),
  ('c5', '2026-11-02', 'Hospedagem',    'Hotel Serra Exemplo', 'itau_cc',     'viagens',      'pessoal', 1, 1, 150000, 150000, 150000, 'Hospedagem');
INSERT INTO compra_lancamento (compra_id, lancamento_id) VALUES
  ('c1', 1), ('c2', 2), ('c3', 10), ('c3', 6), ('c4', 4), ('c5', 5);

INSERT INTO viagem (id, chave, nome, destino, ida, volta, empresa) VALUES
  (1, 'serra-2026', 'Serra Teste', 'Serra', '2026-11-01', '2026-11-05', 0),
  (2, 'congresso-2026', 'Congresso Teste', 'Capital', '2026-08-10', '2026-08-12', 1);
INSERT INTO viagem_compra (compra_id, viagem_id) VALUES ('c5', 1);
INSERT INTO ferias (id, chave, inicio, fim, grupo, nota) VALUES
  (1, 'ferias-2026', '2026-07-01', '2026-07-15', '2025/2026', 'Férias de julho');

INSERT INTO fato_vinculo (id, tipo, de_pessoa_id, para_pessoa_id, valor_centavos, status, nota, criado_em) VALUES
  ('v-aberto',  'emprestimo', 'daniel', 'thiago', 200000, 'aberto',  'Empréstimo teste', '2026-09-01 10:00:00'),
  ('v-quitado', 'ajuda',      'daniel', 'lilian', 50000,  'quitado', 'Ajuda teste',      '2026-08-01 10:00:00');

INSERT INTO dim_ai_subscription (provider_key, name, category, plan_name, billing_cycle, cost_usd, cost_brl,
                                 balance_usd, total_spent_usd, month_spent_usd, renewal_date, status) VALUES
  ('prov-a', 'Provedor A', 'Agent / Editor', 'Pro', 'monthly', 20, 120, 50, 300, 20, '2026-12-01', 'active'),
  ('prov-b', 'Provedor B', 'API', 'Pay as you go', 'usage', 0, 0, 15, 80, 7, NULL, 'active');
INSERT INTO dim_ai_model_pricing (provider_key, model_name, input_cache_hit_usd, input_cache_miss_usd, output_usd, context_window) VALUES
  ('prov-a', 'modelo-a-grande', 0.3, 3, 15, '200k'),
  ('prov-b', 'modelo-b-mini', 0.05, 0.5, 2, '128k');

INSERT INTO sankey_link (periodo, nivel, origem, destino, valor, tipo, ordem) VALUES
  ('2026-11', 1, 'Renda', 'Casa', 630, NULL, 1),
  ('2026-11', 1, 'Renda', 'Pessoal', 175.9, NULL, 2),
  ('2026-11', 1, 'Renda', 'Reserva', 194.1, NULL, 3),
  ('2026-11', 2, 'Casa', 'Supermercado e feira', 630, 'necessidade', 1),
  ('2026-11', 2, 'Pessoal', 'Restaurantes, bares e delivery', 175.9, 'desejo', 2),
  ('2026-11', 2, 'Reserva', 'Aporte em investimento', 194.1, 'futuro', 3);
`;

export function seedSql(cenario: Cenario = 'base'): string {
	return cenario === 'vazio' ? REFERENCIAS : REFERENCIAS + BASE;
}

/** Cria (ou completa) o SQLite em `path` com o schema e o cenário. */
export function seedDb(path: string, cenario: Cenario = 'base'): DatabaseSync {
	const db = openDb(path) as DatabaseSync;
	db.exec(seedSql(cenario));
	return db;
}

const chave = (ano: number, mes: number) => `${ano}-${String(mes).padStart(2, '0')}`;

/**
 * O `Ledger` que o app montaria para este banco (mesmo caminho de `fetchLedger`:
 * `/api/leitura/bootstrap/<mês>` + ano e mês de hoje).
 */
export function ledgerFrom(db: DatabaseSync, ano = ANO, mes = MES) {
	const mesAtual = chave(ano, mes);
	const boot = rows(db as never, 'bootstrap', mesAtual);
	// Mesmo pós-processamento de loadBootstrap (src/lib/read-model/client.ts).
	return JSON.parse(
		JSON.stringify({
			year: ano,
			month: mes,
			mesAtual,
			...boot,
			viagens: boot.viagens.map((v: { compra_ids?: unknown }) => ({
				...v,
				compra_ids: Array.isArray(v.compra_ids) ? v.compra_ids : []
			}))
		})
	);
}
