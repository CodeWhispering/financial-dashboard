// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import App from '../src/App.vue';
import { createStore } from '../src/store.js';
import { CSV_ONE_COLUMN, OFX_SGML, toWindows1252 } from './fixtures.js';

let app;
let root;
const $ = (s) => root.querySelector(s);
const $$ = (s) => [...root.querySelectorAll(s)];
const button = (text) => $$('button').find((b) => b.textContent.trim().startsWith(text));
const flush = async () => {
  await nextTick();
  await new Promise((r) => setTimeout(r, 0));
  await nextTick();
};

function memory() {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
}

function mount(store = createStore({ storage: memory(), today: '2026-12-02' })) {
  root = document.createElement('div');
  document.body.append(root);
  app = createApp(App, { store });
  app.mount(root);
  return store;
}

async function chooseFile(file) {
  const input = $('[data-testid="import-file"]');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
  await flush();
  await flush();
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  app.unmount();
  root.remove();
});

describe('Caixa', () => {
  it('tela inicial com as três formas de começar', () => {
    mount();
    expect($('h1').textContent).toContain('Suas finanças em um painel');
    expect(button('Importar extrato')).toBeTruthy();
    expect(button('Ver com dados de exemplo')).toBeTruthy();
  });

  it('dados de exemplo ficam identificados e podem ser removidos', async () => {
    const store = mount();
    button('Ver com dados de exemplo').click();
    await flush();
    expect($('.demo-banner').textContent).toContain('Dados de exemplo');
    // em 02/12 o salário do dia 5 ainda não caiu
    expect($('.kpi--income .kpi__value').textContent).not.toContain('5.200');
    $('[aria-label="Mês anterior"]').click();
    await flush();
    expect($('.month-nav select').value).toBe('2026-11');
    expect($('.kpi--income .kpi__value').textContent).toMatch(/R\$\s5\.\d{3},\d{2}|R\$\s[67]\.\d{3},\d{2}/);
    $('[aria-label="Próximo mês"]').click();
    await flush();
    expect($$('.badge--demo').length).toBeGreaterThan(0);
    expect($('.month-nav select').value).toBe('2026-12');
    button('Remover exemplo').click();
    await flush();
    expect(store.state.transactions).toHaveLength(0);
    expect($('.welcome')).not.toBeNull();
  });

  it('importa OFX em Windows-1252: prévia, confirmação, categorias e mês', async () => {
    const store = mount();
    button('Importar extrato').click();
    await chooseFile(new File([toWindows1252(OFX_SGML)], 'extrato.ofx'));
    expect($('.import-summary').textContent).toContain('3');
    expect($('.import-list').textContent).toContain('PADARIA SÃO JOÃO & CIA');
    expect($('.import-errors summary').textContent).toBe('1 linha ignorada');
    $$('dialog[open] button').find((b) => b.textContent.includes('Importar 3')).click();
    await flush();

    expect(store.state.month).toBe('2026-11');
    expect($('.toast').textContent).toContain('3 lançamentos importados');
    const categories = Object.fromEntries(store.state.transactions.map((t) => [t.description, t.category]));
    expect(categories).toEqual({ 'PADARIA SÃO JOÃO & CIA': 'alimentacao', 'SALARIO — FOLHA DE PAGAMENTO': 'salario', 'ALUGUEL NOVEMBRO': 'moradia' });
    expect($$('.data-table--tx tbody tr')).toHaveLength(3);

    // o mesmo arquivo de novo não duplica
    button('Importar extrato').click();
    await chooseFile(new File([toWindows1252(OFX_SGML)], 'extrato.ofx'));
    $$('dialog[open] button').find((b) => b.textContent.includes('Importar 3')).click();
    await flush();
    expect(store.state.transactions).toHaveLength(3);
    expect($('.toast').textContent).toContain('3 já existiam e foram ignorados');
  });

  it('CSV inválido mostra o motivo', async () => {
    mount();
    button('Importar extrato').click();
    await chooseFile(new File(['Nome;Idade\nAna;30'], 'planilha.csv', { type: 'text/csv' }));
    expect($('dialog[open] .alert').textContent).toContain('Não encontrei as colunas');
    await chooseFile(new File([CSV_ONE_COLUMN], 'extrato.csv', { type: 'text/csv' }));
    expect($('dialog[open] .alert')).toBeNull();
    expect($('.import-summary').textContent).toContain('3');
  });

  it('lançamento manual com validação e desfazer exclusão', async () => {
    const store = mount();
    button('+ Lançamento').click();
    await flush();
    const dialog = $('dialog[open]');
    dialog.querySelector('form').dispatchEvent(new Event('submit'));
    await flush();
    expect(dialog.textContent).toContain('Descreva o lançamento.');
    expect(dialog.textContent).toContain('Informe um valor diferente de zero.');

    const set = (sel, value) => {
      const el = dialog.querySelector(sel);
      el.value = value;
      el.dispatchEvent(new Event('input'));
    };
    set('#tx-description', 'Feira do sábado');
    set('input[inputmode="decimal"]', '87,50');
    dialog.querySelector('form').dispatchEvent(new Event('submit'));
    await flush();
    expect(store.state.transactions[0]).toMatchObject({ description: 'Feira do sábado', amountCents: -8750, category: 'mercado', date: '2026-12-02', source: 'manual' });
    expect($('.kpi--expense .kpi__value').textContent).toContain('87,50');

    $('[aria-label="Excluir Feira do sábado"]').click();
    await flush();
    expect(store.state.transactions).toHaveLength(0);
    button('Desfazer').click();
    await flush();
    expect(store.state.transactions).toHaveLength(1);
  });

  it('orçamento acima do limite avisa com ícone e texto', async () => {
    const store = mount();
    store.importTransactions([{ date: '2026-12-01', description: 'Supermercado', amountCents: -60000 }], 'csv');
    store.setBudget('mercado', 50000);
    await flush();
    const row = $$('.budget__row').find((r) => r.textContent.includes('Mercado'));
    expect(row.querySelector('.budget__status.is-over').textContent).toContain('⚠');
    expect(row.textContent).toContain('100,00 acima');
    row.click();
    await flush();
    expect($$('.filters select')[1].value).toBe('mercado');
  });

  it('gráficos têm tabela alternativa', async () => {
    const store = mount();
    store.loadDemo();
    await flush();
    const toggles = $$('button').filter((b) => b.textContent === 'Ver tabela');
    expect(toggles).toHaveLength(2);
    toggles.forEach((b) => b.click());
    await flush();
    const tables = $$('.chart .data-table');
    expect(tables).toHaveLength(2);
    expect(tables[1].querySelectorAll('tbody tr')).toHaveLength(6);
  });
});
