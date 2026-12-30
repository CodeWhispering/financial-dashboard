import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { filterTransactions, fingerprint, prepareImport, recategorize, sortTransactions, validateTransaction } from '../src/lib/model.js';
import { availableMonths, change, dailyBalance, expensesByCategory, monthSummary, monthlySeries, niceRange, niceScale } from '../src/lib/stats.js';
import { STORAGE_KEY, loadState, sanitizeState } from '../src/lib/storage.js';
import { createStore } from '../src/store.js';

let n = 0;
const tx = (date, description, amountCents, category, extra = {}) => ({ id: `x${++n}`, date, description, amountCents, category, source: 'manual', ...extra });
const ids = () => {
  let i = 0;
  return () => `new-${++i}`;
};

describe('lançamentos', () => {
  it('valida', () => {
    expect(validateTransaction({ date: '2026-12-01', description: 'Ok', amountCents: -100, category: 'mercado' })).toEqual({});
    const e = validateTransaction({ date: '2026-02-30', description: ' ', amountCents: 0, category: 'x' });
    expect(Object.keys(e).sort()).toEqual(['amount', 'category', 'date', 'description']);
  });

  it('importa sem duplicar (FITID e data+valor+descrição)', () => {
    const existing = [tx('2026-11-03', 'Padaria', -4590, 'alimentacao', { fitid: 'A1', source: 'ofx' }), tx('2026-11-04', 'Café', -800, 'alimentacao')];
    const incoming = [
      { fitid: 'A1', date: '2026-11-03', description: 'Padaria', amountCents: -4590 },
      { fitid: 'A2', date: '2026-11-03', description: 'Padaria', amountCents: -4590 }, // outra compra igual, FITID diferente
      { date: '2026-11-04', description: 'CAFÉ', amountCents: -800 }, // já existe
      { date: '2026-11-04', description: 'Café', amountCents: -800 }, // segundo café do dia: novo
      { date: '2026-11-05', description: 'UBER *TRIP', amountCents: -2350 },
    ];
    const { fresh, duplicates } = prepareImport(incoming, existing, { rules: [], source: 'ofx', newId: ids() });
    expect(duplicates).toBe(2);
    expect(fresh.map((t) => [t.description, t.category, t.fitid ?? null])).toEqual([
      ['Padaria', 'alimentacao', 'A2'],
      ['Café', 'outros', null],
      ['UBER *TRIP', 'transporte', null],
    ]);
    expect(fresh[0]).toMatchObject({ id: 'new-1', source: 'ofx' });
    expect(fingerprint({ date: '2026-01-01', amountCents: 1, description: ' Café  ' })).toBe('2026-01-01|1|cafe');
  });

  it('reaplica regras só nos importados e respeita categoria corrigida à mão', () => {
    const list = [
      tx('2026-11-01', 'Padaria X', -100, 'alimentacao', { source: 'ofx' }),
      tx('2026-11-01', 'Padaria X', -100, 'alimentacao', { source: 'ofx', categoryLocked: true }),
      tx('2026-11-01', 'Padaria X', -100, 'alimentacao'),
    ];
    const { transactions, changed } = recategorize(list, [{ match: 'padaria x', category: 'mercado' }]);
    expect(changed).toBe(1);
    expect(transactions.map((t) => t.category)).toEqual(['mercado', 'alimentacao', 'alimentacao']);
  });

  it('filtra e ordena', () => {
    const list = [tx('2026-11-01', 'Supermercado', -5000, 'mercado'), tx('2026-11-02', 'Salário', 500000, 'salario'), tx('2026-10-30', 'Farmácia', -2000, 'saude')];
    expect(filterTransactions(list, { month: '2026-11' })).toHaveLength(2);
    expect(filterTransactions(list, { kind: 'income' }).map((t) => t.description)).toEqual(['Salário']);
    expect(filterTransactions(list, { query: 'farmacia' })).toHaveLength(1);
    expect(filterTransactions(list, { query: 'saude' })).toHaveLength(1); // busca na categoria também
    expect(filterTransactions(list, { category: 'mercado' })).toHaveLength(1);
    expect(sortTransactions(list).map((t) => t.date)).toEqual(['2026-11-02', '2026-11-01', '2026-10-30']);
    expect(sortTransactions(list, 'amount', 'asc')[0].description).toBe('Supermercado');
  });
});

describe('números do painel', () => {
  const list = [
    tx('2026-11-05', 'Salário', 520000, 'salario'),
    tx('2026-11-08', 'Aluguel', -165000, 'moradia'),
    tx('2026-11-10', 'Mercado', -40000, 'mercado'),
    tx('2026-11-20', 'Mercado', -30000, 'mercado'),
    tx('2026-12-01', 'Mercado', -10000, 'mercado'),
    tx('2026-12-02', 'Freela', 150000, 'freelance'),
  ];

  it('resumo do mês e variação', () => {
    expect(monthSummary(list, '2026-11')).toEqual({ income: 520000, expense: 235000, balance: 285000, count: 4 });
    expect(change(150, 100)).toBeCloseTo(0.5);
    expect(change(100, 0)).toBeNull();
  });

  it('despesas por categoria com orçamento', () => {
    const result = expensesByCategory(list, '2026-11', { mercado: 60000, lazer: 20000 });
    expect(result).toEqual([
      { key: 'moradia', label: 'Moradia', spent: 165000, budget: null, ratio: null },
      { key: 'mercado', label: 'Mercado', spent: 70000, budget: 60000, ratio: 70000 / 60000 },
      { key: 'lazer', label: 'Lazer', spent: 0, budget: 20000, ratio: 0 },
    ]);
  });

  it('saldo acumulado até hoje no mês atual', () => {
    const points = dailyBalance(list, '2026-12', '2026-12-02');
    expect(points).toEqual([
      { day: 1, date: '2026-12-01', balance: -10000, delta: -10000 },
      { day: 2, date: '2026-12-02', balance: 140000, delta: 150000 },
    ]);
    expect(dailyBalance(list, '2026-11', '2026-12-02')).toHaveLength(30);
    expect(dailyBalance(list, '2027-01', '2026-12-02')).toEqual([]);
  });

  it('série mensal e meses disponíveis', () => {
    expect(monthlySeries(list, '2026-12', 3)).toEqual([
      { month: '2026-10', income: 0, expense: 0 },
      { month: '2026-11', income: 520000, expense: 235000 },
      { month: '2026-12', income: 150000, expense: 10000 },
    ]);
    expect(availableMonths(list, '2027-01')).toEqual(['2027-01', '2026-12', '2026-11']);
  });

  it('escalas redondas', () => {
    expect(niceScale(523000)).toMatchObject({ max: 600000, step: 200000 });
    expect(niceScale(0).max).toBe(4);
    const r = niceRange(-10000, 140000);
    expect(r.min).toBeLessThanOrEqual(-10000);
    expect(r.max).toBeGreaterThanOrEqual(140000);
    expect(r.ticks).toContain(0);
  });
});

describe('armazenamento e store', () => {
  const memory = () => {
    const data = new Map();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
  };

  it('limpa dados inválidos', () => {
    const s = sanitizeState({
      transactions: [
        { id: 'a', date: '2026-11-01', description: 'Ok', amountCents: -100, category: 'mercado', source: 'ofx', fitid: 'F1' },
        { id: 'a', date: '2026-11-01', description: 'Repetido', amountCents: -100 },
        { id: 'b', date: '2026-13-01', description: 'Data ruim', amountCents: -100 },
        { id: 'c', date: '2026-11-01', description: 'Valor', amountCents: 1.5 },
        { id: 'd', date: '2026-11-01', description: 'Categoria', amountCents: 300, category: 'nao-existe' },
      ],
      budgets: { mercado: 100000, lazer: -5, inventada: 10 },
      rules: [{ match: 'ok', category: 'mercado' }, { match: 'x', category: 'mercado' }],
    });
    expect(s.transactions.map((t) => [t.id, t.category])).toEqual([['a', 'mercado'], ['d', 'outras-receitas']]);
    expect(s.budgets).toEqual({ mercado: 100000 });
    expect(s.rules).toEqual([{ match: 'ok', category: 'mercado' }]);
    expect(loadState({ getItem: () => '{quebrado' })).toEqual({ transactions: [], budgets: {}, rules: [] });
  });

  it('store salva, importa, cria regras e remove o exemplo', async () => {
    const storage = memory();
    const store = createStore({ storage, today: '2026-12-02' });
    store.loadDemo();
    await nextTick();
    expect(JSON.parse(storage.data.get(STORAGE_KEY)).transactions.length).toBeGreaterThan(50);

    const r = store.importTransactions([{ date: '2026-12-01', description: 'Padaria São João', amountCents: -1200 }], 'csv');
    expect(r).toMatchObject({ added: 1, duplicates: 0, months: ['2026-12'] });
    expect(store.importTransactions([{ date: '2026-12-01', description: 'Padaria São João', amountCents: -1200 }], 'csv').duplicates).toBe(1);

    expect(store.addRule({ match: 'padaria sao joao', category: 'mercado' })).toEqual({ changed: 1 });
    expect(store.addRule({ match: 'Padaria São João', category: 'lazer' }).error).toMatch(/Já existe/);

    store.clearDemo();
    expect(store.state.transactions.map((t) => t.description)).toEqual(['Padaria São João']);
    expect(store.state.transactions[0].category).toBe('mercado');

    // editar a categoria à mão trava contra as regras
    store.saveTransaction({ ...store.state.transactions[0], category: 'alimentacao' });
    expect(store.applyRules()).toBe(0);
    expect(store.state.transactions[0]).toMatchObject({ category: 'alimentacao', categoryLocked: true });

    const removed = store.deleteTransaction(store.state.transactions[0].id);
    expect(store.state.transactions).toHaveLength(0);
    store.restoreTransaction(removed);
    expect(store.state.transactions).toHaveLength(1);

    store.setBudget('mercado', 0);
    expect(store.state.budgets.mercado).toBeUndefined();
    await nextTick();
    expect(createStore({ storage, today: '2026-12-02' }).state.transactions).toHaveLength(1);
  });
});
