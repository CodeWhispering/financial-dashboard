// Categorias e categorização automática por regras ("contém X → categoria Y").

export const CATEGORIES = [
  { key: 'moradia', label: 'Moradia', kind: 'expense' },
  { key: 'contas', label: 'Contas da casa', kind: 'expense' },
  { key: 'mercado', label: 'Mercado', kind: 'expense' },
  { key: 'alimentacao', label: 'Restaurantes e delivery', kind: 'expense' },
  { key: 'transporte', label: 'Transporte', kind: 'expense' },
  { key: 'saude', label: 'Saúde', kind: 'expense' },
  { key: 'educacao', label: 'Educação', kind: 'expense' },
  { key: 'lazer', label: 'Lazer', kind: 'expense' },
  { key: 'assinaturas', label: 'Assinaturas', kind: 'expense' },
  { key: 'compras', label: 'Compras', kind: 'expense' },
  { key: 'tarifas', label: 'Tarifas e impostos', kind: 'expense' },
  { key: 'outros', label: 'Outras despesas', kind: 'expense' },
  { key: 'salario', label: 'Salário', kind: 'income' },
  { key: 'freelance', label: 'Freelance', kind: 'income' },
  { key: 'rendimentos', label: 'Rendimentos', kind: 'income' },
  { key: 'outras-receitas', label: 'Outras receitas', kind: 'income' },
];

const BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));
export const categoryLabel = (key) => BY_KEY.get(key)?.label ?? 'Sem categoria';
export const isCategory = (key) => BY_KEY.has(key);
export const categoriesFor = (kind) => CATEGORIES.filter((c) => c.kind === kind);
export const defaultCategory = (amountCents) => (amountCents >= 0 ? 'outras-receitas' : 'outros');

/** Minúsculas, sem acento e com espaços simples: "  Pão de AÇÚCAR " → "pao de acucar" */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Regras prontas com palavras comuns em extratos brasileiros. São só sugestões:
 * as regras do usuário vêm antes e qualquer lançamento pode ser corrigido à mão.
 */
export const BUILTIN_RULES = [
  ['aluguel', 'moradia'],
  ['condominio', 'moradia'],
  ['energia', 'contas'],
  ['enel', 'contas'],
  ['cpfl', 'contas'],
  ['sabesp', 'contas'],
  ['agua e esgoto', 'contas'],
  ['internet', 'contas'],
  ['telefonia', 'contas'],
  ['supermercado', 'mercado'],
  ['mercado', 'mercado'],
  ['atacadao', 'mercado'],
  ['hortifruti', 'mercado'],
  ['padaria', 'alimentacao'],
  ['restaurante', 'alimentacao'],
  ['ifood', 'alimentacao'],
  ['lanchonete', 'alimentacao'],
  ['uber', 'transporte'],
  ['99app', 'transporte'],
  ['posto', 'transporte'],
  ['combustivel', 'transporte'],
  ['estacionamento', 'transporte'],
  ['pedagio', 'transporte'],
  ['farmacia', 'saude'],
  ['drogaria', 'saude'],
  ['droga raia', 'saude'],
  ['laboratorio', 'saude'],
  ['clinica', 'saude'],
  ['mensalidade', 'educacao'],
  ['faculdade', 'educacao'],
  ['curso', 'educacao'],
  ['livraria', 'educacao'],
  ['cinema', 'lazer'],
  ['ingresso', 'lazer'],
  ['steam', 'lazer'],
  ['netflix', 'assinaturas'],
  ['spotify', 'assinaturas'],
  ['prime video', 'assinaturas'],
  ['youtube premium', 'assinaturas'],
  ['tarifa', 'tarifas'],
  ['iof', 'tarifas'],
  ['anuidade', 'tarifas'],
  ['juros', 'tarifas'],
  ['salario', 'salario'],
  ['folha de pagamento', 'salario'],
  ['rendimento', 'rendimentos'],
  ['rend pago', 'rendimentos'],
].map(([match, category]) => ({ match, category }));

/** Valida uma regra criada pelo usuário. */
export function validateRule(rule) {
  const match = normalizeText(rule?.match);
  if (match.length < 2) return { error: 'Use pelo menos 2 letras ou números.' };
  if (match.length > 60) return { error: 'Use até 60 caracteres.' };
  if (!isCategory(rule?.category)) return { error: 'Escolha uma categoria.' };
  return { rule: { match, category: rule.category } };
}

/**
 * Categoria de um lançamento: primeira regra do usuário que combina, depois as prontas.
 * Uma regra de despesa não se aplica a uma receita (e vice-versa).
 */
export function categorize(description, amountCents, userRules = []) {
  const text = ` ${normalizeText(description)} `;
  const kind = amountCents >= 0 ? 'income' : 'expense';
  for (const rule of [...userRules, ...BUILTIN_RULES]) {
    const category = BY_KEY.get(rule.category);
    if (!category || category.kind !== kind) continue;
    if (text.includes(` ${normalizeText(rule.match)} `) || text.includes(` ${normalizeText(rule.match)}`)) return rule.category;
  }
  return defaultCategory(amountCents);
}
