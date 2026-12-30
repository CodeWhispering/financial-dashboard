// Estado do painel (reativo) e as ações que o alteram. Tudo é salvo no navegador.

import { reactive, watch } from 'vue';
import { validateRule } from './lib/categories.js';
import { toISODate } from './lib/dates.js';
import { DEMO_BUDGETS, demoTransactions } from './lib/demo.js';
import { prepareImport, recategorize } from './lib/model.js';
import { loadState, saveState } from './lib/storage.js';

export const newId = () => globalThis.crypto?.randomUUID?.() ?? `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function createStore({ storage = globalThis.localStorage, today = toISODate(new Date()) } = {}) {
  const saved = loadState(storage);
  const state = reactive({
    ...saved,
    today,
    month: today.slice(0, 7),
    saveError: false,
  });

  watch(
    () => [state.transactions, state.budgets, state.rules],
    () => {
      state.saveError = !saveState({ transactions: state.transactions, budgets: state.budgets, rules: state.rules }, storage);
    },
    { deep: true },
  );

  return {
    state,

    saveTransaction(t) {
      const index = state.transactions.findIndex((x) => x.id === t.id);
      if (index === -1) state.transactions.push({ ...t, id: newId(), source: 'manual' });
      else {
        const old = state.transactions[index];
        // categoria trocada à mão não é sobrescrita ao reaplicar regras
        const categoryLocked = old.categoryLocked || old.category !== t.category;
        state.transactions[index] = { ...old, ...t, ...(categoryLocked && old.source !== 'manual' ? { categoryLocked: true } : {}) };
      }
    },

    deleteTransaction(id) {
      const index = state.transactions.findIndex((t) => t.id === id);
      if (index === -1) return null;
      return state.transactions.splice(index, 1)[0];
    },

    restoreTransaction(t) {
      if (!state.transactions.some((x) => x.id === t.id)) state.transactions.push(t);
    },

    /** @returns {{ added: number, duplicates: number }} */
    importTransactions(incoming, source) {
      const { fresh, duplicates } = prepareImport(incoming, state.transactions, { rules: state.rules, source, newId });
      state.transactions.push(...fresh);
      return { added: fresh.length, duplicates, months: [...new Set(fresh.map((t) => t.date.slice(0, 7)))].sort() };
    },

    setBudget(category, cents) {
      if (cents > 0) state.budgets[category] = cents;
      else delete state.budgets[category];
    },

    addRule(raw) {
      const { rule, error } = validateRule(raw);
      if (error) return { error };
      if (state.rules.some((r) => r.match === rule.match)) return { error: 'Já existe uma regra com esse texto.' };
      state.rules.unshift(rule);
      return { changed: this.applyRules() };
    },

    removeRule(match) {
      state.rules = state.rules.filter((r) => r.match !== match);
    },

    applyRules() {
      const { transactions, changed } = recategorize(state.transactions, state.rules);
      if (changed) state.transactions = transactions;
      return changed;
    },

    loadDemo() {
      const demo = demoTransactions(state.today);
      state.transactions.push(...demo.filter((d) => !state.transactions.some((t) => t.id === d.id)));
      for (const [k, v] of Object.entries(DEMO_BUDGETS)) if (!state.budgets[k]) state.budgets[k] = v;
    },

    clearDemo() {
      state.transactions = state.transactions.filter((t) => t.source !== 'demo');
    },
  };
}
