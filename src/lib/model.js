// Lançamentos: validação, importação sem duplicar e filtros.

import { categorize, categoryLabel, isCategory, normalizeText } from './categories.js';
import { isValidISODate } from './dates.js';

export const MAX_CENTS = 100_000_000_00; // R$ 100 milhões por lançamento

/**
 * Valida os campos do formulário. amountCents já vem com o sinal (despesa negativa).
 * @returns {Record<string, string>}
 */
export function validateTransaction(t) {
  const errors = {};
  if (!isValidISODate(t.date)) errors.date = 'Informe uma data válida.';
  const description = String(t.description ?? '').trim();
  if (!description) errors.description = 'Descreva o lançamento.';
  else if (description.length > 140) errors.description = 'Use até 140 caracteres.';
  if (!Number.isInteger(t.amountCents) || t.amountCents === 0) errors.amount = 'Informe um valor diferente de zero.';
  else if (Math.abs(t.amountCents) > MAX_CENTS) errors.amount = 'Valor alto demais.';
  if (!isCategory(t.category)) errors.category = 'Escolha uma categoria.';
  return errors;
}

/** Chave para reconhecer o mesmo lançamento importado duas vezes. */
export function fingerprint(t) {
  return `${t.date}|${t.amountCents}|${normalizeText(t.description)}`;
}

/**
 * Prepara lançamentos importados: categoriza, marca duplicados (pelo FITID do OFX ou
 * por data+valor+descrição) e devolve só os novos.
 */
export function prepareImport(incoming, existing, { rules, source, newId }) {
  const fitids = new Set(existing.map((t) => t.fitid).filter(Boolean));
  const prints = new Map();
  for (const t of existing) prints.set(fingerprint(t), (prints.get(fingerprint(t)) ?? 0) + 1);

  const fresh = [];
  let duplicates = 0;
  for (const t of incoming) {
    if (t.fitid && fitids.has(t.fitid)) {
      duplicates++;
      continue;
    }
    // Dois cafés iguais no mesmo dia são legítimos: só conta como duplicado
    // até a quantidade que já existe.
    const fp = fingerprint(t);
    if (!t.fitid && prints.get(fp) > 0) {
      prints.set(fp, prints.get(fp) - 1);
      duplicates++;
      continue;
    }
    if (t.fitid) fitids.add(t.fitid);
    fresh.push({
      id: newId(),
      date: t.date,
      description: t.description,
      amountCents: t.amountCents,
      category: categorize(t.description, t.amountCents, rules),
      source,
      ...(t.fitid ? { fitid: t.fitid } : {}),
    });
  }
  return { fresh, duplicates };
}

/** Aplica as regras do usuário de novo em lançamentos já existentes (só os importados). */
export function recategorize(transactions, rules) {
  let changed = 0;
  const result = transactions.map((t) => {
    if ((t.source !== 'ofx' && t.source !== 'csv') || t.categoryLocked) return t;
    const category = categorize(t.description, t.amountCents, rules);
    if (category === t.category) return t;
    changed++;
    return { ...t, category };
  });
  return { transactions: result, changed };
}

export function filterTransactions(list, { month, category = 'all', kind = 'all', query = '' }) {
  const words = normalizeText(query).split(' ').filter(Boolean);
  return list
    .filter((t) => (!month || t.date.startsWith(month)))
    .filter((t) => category === 'all' || t.category === category)
    .filter((t) => kind === 'all' || (kind === 'income' ? t.amountCents > 0 : t.amountCents < 0))
    .filter((t) => {
      if (!words.length) return true;
      const hay = normalizeText(`${t.description} ${categoryLabel(t.category)}`);
      return words.every((w) => hay.includes(w));
    });
}

const SORTS = {
  date: (a, b) => a.date.localeCompare(b.date),
  amount: (a, b) => a.amountCents - b.amountCents,
  description: (a, b) => a.description.localeCompare(b.description, 'pt-BR'),
};

export function sortTransactions(list, key = 'date', dir = 'desc') {
  const base = SORTS[key] ?? SORTS.date;
  const sign = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => sign * base(a, b) || sign * a.id.localeCompare(b.id));
}
