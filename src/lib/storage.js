// Dados no navegador, validados ao carregar (o localStorage pode ter sido editado à mão).

import { isCategory } from './categories.js';
import { isValidISODate } from './dates.js';
import { MAX_CENTS } from './model.js';

export const STORAGE_KEY = 'financial-dashboard:v1';

export function sanitizeTransaction(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || !/^[\w-]{1,64}$/.test(raw.id)) return null;
  if (!isValidISODate(raw.date)) return null;
  if (!Number.isInteger(raw.amountCents) || raw.amountCents === 0 || Math.abs(raw.amountCents) > MAX_CENTS) return null;
  const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 140) : '';
  if (!description) return null;
  return {
    id: raw.id,
    date: raw.date,
    description,
    amountCents: raw.amountCents,
    category: isCategory(raw.category) ? raw.category : raw.amountCents > 0 ? 'outras-receitas' : 'outros',
    source: ['manual', 'ofx', 'csv', 'demo'].includes(raw.source) ? raw.source : 'manual',
    ...(typeof raw.fitid === 'string' && raw.fitid ? { fitid: raw.fitid.slice(0, 64) } : {}),
    ...(raw.categoryLocked === true ? { categoryLocked: true } : {}),
  };
}

export function sanitizeState(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const transactions = [];
  for (const item of Array.isArray(data.transactions) ? data.transactions : []) {
    const t = sanitizeTransaction(item);
    if (t && !seen.has(t.id)) {
      seen.add(t.id);
      transactions.push(t);
    }
  }
  const budgets = {};
  for (const [key, value] of Object.entries(data.budgets ?? {})) {
    if (isCategory(key) && Number.isInteger(value) && value > 0 && value <= MAX_CENTS) budgets[key] = value;
  }
  const rules = (Array.isArray(data.rules) ? data.rules : [])
    .filter((r) => r && typeof r.match === 'string' && r.match.length >= 2 && r.match.length <= 60 && isCategory(r.category))
    .slice(0, 200)
    .map((r) => ({ match: r.match, category: r.category }));
  return { transactions, budgets, rules };
}

export function loadState(storage = globalThis.localStorage) {
  try {
    return sanitizeState(JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitizeState(null);
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, ...state }));
    return true;
  } catch {
    return false;
  }
}
