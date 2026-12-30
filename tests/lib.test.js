import { describe, expect, it } from 'vitest';
import { categorize, normalizeText, validateRule } from '../src/lib/categories.js';
import { detectColumns, detectSeparator, exportCSV, importCSV, parseCSV } from '../src/lib/csv.js';
import { addMonths, daysInMonth, monthLabel, parseDate } from '../src/lib/dates.js';
import { demoTransactions } from '../src/lib/demo.js';
import { formatAxis, formatBRL, formatSigned, parseMoney } from '../src/lib/money.js';
import { decodeOFX, parseOFX, parseOFXDate } from '../src/lib/ofx.js';
import { CSV_ONE_COLUMN, CSV_SPLIT, OFX_SGML, OFX_XML, toWindows1252 } from './fixtures.js';

describe('dinheiro', () => {
  it.each([
    ['1.234,56', 123456],
    ['-1.234,56', -123456],
    ['R$ 10', 1000],
    ['R$ 1.000,00', 100000],
    ['(50,00)', -5000],
    ['1,5', 150],
    ['10.5', 1050],
    ['1.000', 100000],
    ['1,234.56', 123456],
    ['150,00-', -15000],
    ['+12', 1200],
    ['abc', null],
    ['1,234', null],
    ['', null],
    ['1.2.3,4,5', null],
  ])('parseMoney(%s) = %s', (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it('formato OFX com ponto decimal', () => {
    expect(parseMoney('-1234.56', { decimal: '.' })).toBe(-123456);
    expect(parseMoney('-23.5', { decimal: '.' })).toBe(-2350);
  });

  it('formata', () => {
    expect(formatBRL(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56');
    expect(formatSigned(-500).replace(/\s/g, ' ')).toBe('− R$ 5,00');
    expect(formatSigned(500).replace(/\s/g, ' ')).toBe('+ R$ 5,00');
    expect(formatAxis(450000)).toBe('R$ 4,5 mil');
    expect(formatAxis(50000)).toBe('R$ 500');
    expect(formatAxis(-200000)).toBe('−R$ 2 mil');
  });
});

describe('datas', () => {
  it('lê formatos brasileiros e ISO', () => {
    expect(parseDate('05/03/2026')).toBe('2026-03-05');
    expect(parseDate('5/3/26')).toBe('2026-03-05');
    expect(parseDate('2026-03-05T10:00')).toBe('2026-03-05');
    expect(parseDate('31/11/2026')).toBeNull();
    expect(parseDate('ontem')).toBeNull();
  });

  it('meses', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(daysInMonth('2028-02')).toBe(29);
    expect(monthLabel('2026-12')).toBe('dezembro de 2026');
    expect(monthLabel('2026-12', { short: true })).toBe('dez/26');
  });
});

describe('OFX', () => {
  it('lê OFX 1.x (SGML) em Windows-1252 com acentos e entidades', () => {
    const result = parseOFX(toWindows1252(OFX_SGML));
    expect(result.account).toEqual({ bankId: '0001', accountId: '12345-6', currency: 'BRL' });
    expect(result.transactions).toEqual([
      { fitid: '2026110301', date: '2026-11-03', amountCents: -4590, description: 'PADARIA SÃO JOÃO & CIA', type: 'DEBIT' },
      { fitid: '2026110501', date: '2026-11-05', amountCents: 520000, description: 'SALARIO — FOLHA DE PAGAMENTO', type: 'CREDIT' },
      { fitid: '2026111001', date: '2026-11-10', amountCents: -123456, description: 'ALUGUEL NOVEMBRO', type: 'DEBIT' },
    ]);
    expect(result.errors).toEqual(['Lançamento 3: data inválida.']);
    expect(result.balance).toEqual({ amountCents: 391954, date: '2026-11-30' });
  });

  it('decodifica pelo cabeçalho', () => {
    expect(decodeOFX(toWindows1252('CHARSET:1252\n<OFX>Ç'))).toContain('Ç');
    expect(decodeOFX(new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8"?><OFX>Ç'))).toContain('Ç');
  });

  it('lê OFX 2.x (XML) de cartão de crédito', () => {
    const result = parseOFX(OFX_XML);
    expect(result.account.accountId).toBe('4111');
    expect(result.transactions.map((t) => [t.fitid, t.amountCents, t.description])).toEqual([
      ['cc-1', -3990, 'NETFLIX.COM'],
      ['cc-2', -2350, 'UBER *TRIP'],
    ]);
  });

  it('recusa o que não é OFX e valida datas', () => {
    expect(() => parseOFX('Data;Valor')).toThrow('não parece ser um extrato OFX');
    expect(parseOFXDate('20260229')).toBeNull();
    expect(parseOFXDate('20280229120000')).toBe('2028-02-29');
  });
});

describe('CSV', () => {
  it('detecta separador e respeita aspas', () => {
    expect(detectSeparator('a;b;c\n1;2;3')).toBe(';');
    expect(detectSeparator('"a;b",c,d')).toBe(',');
    expect(parseCSV('a;"b ""x"";y"\n1;"linha\nquebrada"')).toEqual([['a', 'b "x";y'], ['1', 'linha\nquebrada']]);
  });

  it('acha as colunas pelo cabeçalho', () => {
    expect(detectColumns(['Data', 'Histórico', 'Valor (R$)'])).toMatchObject({ date: 0, description: 1, amount: 2 });
  });

  it('importa valor em uma coluna, ignorando saldo e apontando erros', () => {
    const { transactions, errors } = importCSV(CSV_ONE_COLUMN);
    expect(transactions).toEqual([
      { date: '2026-11-03', description: 'Supermercado Bairro; filial 2', amountCents: -31245 },
      { date: '2026-11-05', description: 'PIX recebido — Projeto freelance', amountCents: 150000 },
      { date: '2026-11-08', description: 'Farmácia', amountCents: -4990 },
    ]);
    expect(errors).toEqual(['Linha 5: data inválida.', 'Linha 6: valor inválido.']);
  });

  it('importa crédito e débito em colunas separadas', () => {
    expect(importCSV(CSV_SPLIT).transactions).toEqual([
      { date: '2026-11-02', description: 'Rendimento', amountCents: 1234 },
      { date: '2026-11-04', description: 'Posto Avenida', amountCents: -15000 },
    ]);
  });

  it('recusa arquivo sem as colunas', () => {
    expect(() => importCSV('Nome;Idade\nAna;30')).toThrow('Não encontrei');
    expect(() => importCSV('')).toThrow('vazio');
  });

  it('exporta para o Excel com proteção contra fórmulas', () => {
    const out = exportCSV(
      [
        { date: '2026-11-03', description: '=HYPERLINK("x")', category: 'mercado', amountCents: -31245 },
        { date: '2026-11-05', description: 'Salário; novembro', category: 'salario', amountCents: 520000 },
      ],
      (k) => k,
    );
    expect(out.startsWith('﻿Data;Descrição;Categoria;Valor\r\n')).toBe(true);
    expect(out).toContain(`03/11/2026;"'=HYPERLINK(""x"")";mercado`);
    expect(out).toContain('"Salário; novembro";salario;5200,00');
    expect(out).toContain(';-312,45');
  });
});

describe('categorização', () => {
  it('normaliza texto', () => {
    expect(normalizeText('  Pão de AÇÚCAR *123 ')).toBe('pao de acucar 123');
  });

  it('usa as regras prontas respeitando receita/despesa', () => {
    expect(categorize('UBER *TRIP', -2350)).toBe('transporte');
    expect(categorize('NETFLIX.COM', -3990)).toBe('assinaturas');
    expect(categorize('SALARIO — FOLHA DE PAGAMENTO', 520000)).toBe('salario');
    expect(categorize('Supermercado Bairro', -1000)).toBe('mercado');
    expect(categorize('Estorno supermercado', 1000)).toBe('outras-receitas'); // regra de despesa não vale para receita
    expect(categorize('Algo sem regra', -1)).toBe('outros');
  });

  it('regras do usuário vêm antes', () => {
    const rules = [{ match: 'padaria sao joao', category: 'mercado' }];
    expect(categorize('PADARIA SÃO JOÃO & CIA', -4590, rules)).toBe('mercado');
    expect(categorize('PADARIA SÃO JOÃO & CIA', -4590)).toBe('alimentacao');
  });

  it('valida regras', () => {
    expect(validateRule({ match: ' Pão ', category: 'mercado' })).toEqual({ rule: { match: 'pao', category: 'mercado' } });
    expect(validateRule({ match: 'x', category: 'mercado' }).error).toBeTruthy();
    expect(validateRule({ match: 'abc', category: 'inexistente' }).error).toBeTruthy();
  });
});

describe('dados de exemplo', () => {
  it('seis meses, determinísticos, sem datas futuras e marcados como demo', () => {
    const a = demoTransactions('2026-12-02');
    expect(a).toEqual(demoTransactions('2026-12-02'));
    expect(new Set(a.map((t) => t.date.slice(0, 7)))).toEqual(new Set(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']));
    expect(a.every((t) => t.date <= '2026-12-02' && t.source === 'demo' && Number.isInteger(t.amountCents))).toBe(true);
  });
});
