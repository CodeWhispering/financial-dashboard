// Importação de extrato em CSV (formato varia de banco para banco) e exportação.

import { normalizeText } from './categories.js';
import { parseDate } from './dates.js';
import { parseMoney } from './money.js';

/** Separador mais provável na primeira linha (fora de aspas). */
export function detectSeparator(text) {
  const line = String(text).split(/\r?\n/).find((l) => l.trim()) ?? '';
  const counts = { ';': 0, ',': 0, '\t': 0 };
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch in counts) counts[ch]++;
  }
  const [best, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return count > 0 ? best : ';';
}

/** CSV conforme a RFC 4180 (aspas, aspas duplicadas, quebras de linha dentro de campos). */
export function parseCSV(text, separator = detectSeparator(text)) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const s = String(text).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === separator) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const COLUMN_HINTS = {
  date: ['data', 'date', 'data lancamento', 'data do lancamento', 'dt lancamento'],
  description: ['descricao', 'historico', 'lancamento', 'description', 'memo', 'estabelecimento', 'titulo', 'detalhes'],
  amount: ['valor', 'amount', 'valor r', 'quantia', 'valor rs'],
  credit: ['credito', 'entrada', 'entradas'],
  debit: ['debito', 'saida', 'saidas'],
};

/** Descobre as colunas pelo cabeçalho. */
export function detectColumns(header) {
  const keys = header.map(normalizeText);
  const find = (hints) => keys.findIndex((k) => hints.includes(k));
  const findLoose = (hints) => keys.findIndex((k) => hints.some((h) => k.startsWith(h)));
  const col = {};
  for (const [name, hints] of Object.entries(COLUMN_HINTS)) {
    const exact = find(hints);
    col[name] = exact !== -1 ? exact : findLoose(hints);
  }
  return col;
}

/**
 * Lê um extrato CSV.
 * Valor numa coluna só (negativo = saída) ou em duas colunas (crédito/débito).
 * @returns {{ transactions: { date, description, amountCents }[], errors: string[] }}
 */
export function importCSV(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('O arquivo está vazio ou não tem cabeçalho.');
  const col = detectColumns(rows[0]);
  const hasAmount = col.amount !== -1;
  const hasSplit = col.credit !== -1 || col.debit !== -1;
  if (col.date === -1 || col.description === -1 || (!hasAmount && !hasSplit)) {
    throw new Error('Não encontrei as colunas de data, descrição e valor no cabeçalho.');
  }

  const transactions = [];
  const errors = [];
  rows.slice(1).forEach((row, i) => {
    const line = i + 2;
    const description = String(row[col.description] ?? '').replace(/\s+/g, ' ').trim();
    // linhas de saldo que alguns bancos colocam no meio do extrato
    if (/^saldo\b/i.test(normalizeText(description))) return;
    const date = parseDate(row[col.date]);
    let amountCents;
    if (hasAmount && String(row[col.amount] ?? '').trim()) amountCents = parseMoney(row[col.amount]);
    else {
      const credit = col.credit !== -1 ? parseMoney(row[col.credit]) : null;
      const debit = col.debit !== -1 ? parseMoney(row[col.debit]) : null;
      amountCents = credit ? Math.abs(credit) : debit ? -Math.abs(debit) : null;
    }
    if (!date) return errors.push(`Linha ${line}: data inválida.`);
    if (amountCents === null || amountCents === 0) return errors.push(`Linha ${line}: valor inválido.`);
    if (!description) return errors.push(`Linha ${line}: sem descrição.`);
    transactions.push({ date, description: description.slice(0, 140), amountCents });
  });
  return { transactions, errors };
}

/** Proteção contra fórmulas ao abrir no Excel (CSV injection). */
function cell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV para o Excel em português: ponto e vírgula, vírgula decimal e BOM. */
export function exportCSV(transactions, categoryLabel) {
  const header = ['Data', 'Descrição', 'Categoria', 'Valor'];
  const lines = transactions.map((t) => [
    `${t.date.slice(8, 10)}/${t.date.slice(5, 7)}/${t.date.slice(0, 4)}`,
    t.description,
    categoryLabel(t.category),
    (t.amountCents / 100).toFixed(2).replace('.', ','),
  ]);
  return '﻿' + [header, ...lines].map((r) => r.map(cell).join(';')).join('\r\n');
}
