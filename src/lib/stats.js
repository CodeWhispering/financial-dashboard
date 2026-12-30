// Números do painel, calculados dos lançamentos.

import { CATEGORIES } from './categories.js';
import { addMonths, daysInMonth, monthOf } from './dates.js';

export function monthSummary(transactions, month) {
  let income = 0;
  let expense = 0;
  let count = 0;
  for (const t of transactions) {
    if (monthOf(t.date) !== month) continue;
    count++;
    if (t.amountCents > 0) income += t.amountCents;
    else expense -= t.amountCents;
  }
  return { income, expense, balance: income - expense, count };
}

/** Variação percentual (null quando não há base para comparar). */
export function change(current, previous) {
  if (!previous) return null;
  return (current - previous) / Math.abs(previous);
}

/** Despesas do mês por categoria, da maior para a menor, com o orçamento ao lado. */
export function expensesByCategory(transactions, month, budgets = {}) {
  const totals = new Map();
  for (const t of transactions) {
    if (monthOf(t.date) !== month || t.amountCents >= 0) continue;
    totals.set(t.category, (totals.get(t.category) ?? 0) - t.amountCents);
  }
  const keys = new Set([...totals.keys(), ...Object.keys(budgets).filter((k) => budgets[k] > 0)]);
  return CATEGORIES.filter((c) => c.kind === 'expense' && keys.has(c.key))
    .map((c) => {
      const spent = totals.get(c.key) ?? 0;
      const budget = budgets[c.key] > 0 ? budgets[c.key] : null;
      return { key: c.key, label: c.label, spent, budget, ratio: budget ? spent / budget : null };
    })
    .sort((a, b) => b.spent - a.spent || (b.budget ?? 0) - (a.budget ?? 0));
}

/**
 * Saldo acumulado dia a dia dentro do mês (começa em zero no dia 1).
 * No mês atual, para em `today`; meses futuros não têm pontos.
 */
export function dailyBalance(transactions, month, today) {
  const days = daysInMonth(month);
  const perDay = new Array(days).fill(0);
  for (const t of transactions) if (monthOf(t.date) === month) perDay[Number(t.date.slice(8, 10)) - 1] += t.amountCents;
  let last = days;
  if (today && monthOf(today) === month) last = Number(today.slice(8, 10));
  else if (today && month > monthOf(today)) last = 0;
  const points = [];
  let running = 0;
  for (let d = 0; d < last; d++) {
    running += perDay[d];
    points.push({ day: d + 1, date: `${month}-${String(d + 1).padStart(2, '0')}`, balance: running, delta: perDay[d] });
  }
  return points;
}

/** Receitas e despesas dos últimos `n` meses terminando em `month`. */
export function monthlySeries(transactions, month, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const m = addMonths(month, i - n + 1);
    const { income, expense } = monthSummary(transactions, m);
    return { month: m, income, expense };
  });
}

/** Meses com lançamentos, do mais recente ao mais antigo (sempre inclui o atual). */
export function availableMonths(transactions, current) {
  const set = new Set(transactions.map((t) => monthOf(t.date)));
  set.add(current);
  return [...set].sort().reverse();
}

/** Escala "redonda" para eixos: 0 até um máximo com passos de 1, 2 ou 5 × 10^n. */
export function niceScale(max, ticks = 4) {
  if (!(max > 0)) return { max: ticks, step: 1, ticks: Array.from({ length: ticks + 1 }, (_, i) => i) };
  const rough = max / ticks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * magnitude).find((s) => s >= rough);
  const top = Math.ceil(max / step) * step;
  return { max: top, step, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) };
}

/** Escala com negativos (para o saldo acumulado, que pode ficar abaixo de zero). */
export function niceRange(min, max, ticks = 4) {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  const { step } = niceScale(hi - lo || 1, ticks);
  const bottom = Math.floor(lo / step) * step;
  const top = Math.ceil(hi / step) * step || step;
  const list = [];
  for (let v = bottom; v <= top + step / 2; v += step) list.push(Math.round(v));
  return { min: bottom, max: top, step, ticks: list };
}
