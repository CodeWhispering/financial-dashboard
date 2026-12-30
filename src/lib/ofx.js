// Leitor de extratos OFX (o formato que os bancos exportam em "Salvar extrato").
// Aceita OFX 1.x (SGML, tags sem fechamento, comum nos bancos brasileiros)
// e OFX 2.x (XML). Escrito do zero, sem dependências.

import { parseMoney } from './money.js';

/**
 * Decodifica os bytes respeitando o cabeçalho: muitos bancos ainda exportam
 * em Windows-1252 ("CHARSET:1252"), o que quebraria os acentos se lido como UTF-8.
 */
export function decodeOFX(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const head = new TextDecoder('latin1').decode(data.subarray(0, 600));
  let encoding = 'utf-8';
  const xmlEnc = /<\?xml[^>]*encoding="([^"]+)"/i.exec(head);
  if (xmlEnc) encoding = xmlEnc[1];
  else if (/CHARSET:\s*(1252|ISO-8859-1|8859-1)/i.test(head) || /ENCODING:\s*USASCII/i.test(head)) encoding = 'windows-1252';
  try {
    return new TextDecoder(encoding.toLowerCase() === 'usascii' ? 'windows-1252' : encoding).decode(data);
  } catch {
    return new TextDecoder('utf-8').decode(data);
  }
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function unescape(value) {
  return value.replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Campos simples de um bloco: <TAG>valor (com ou sem </TAG>). O primeiro de cada nome vence. */
function leafValues(block) {
  const out = {};
  const re = /<([A-Z0-9.]+)>([^<\r\n]*)/gi;
  let m;
  while ((m = re.exec(block))) {
    const tag = m[1].toUpperCase();
    const value = unescape(m[2]).trim();
    if (value && !(tag in out)) out[tag] = value;
  }
  return out;
}

/** "20261205", "20261205120000[-3:BRT]" → '2026-12-05' */
export function parseOFXDate(value) {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(String(value ?? ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  return d.getMonth() + 1 === Number(m[2]) && d.getDate() === Number(m[3]) ? iso : null;
}

function blocks(text, tag) {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)(?=<\\/${tag}>|<${tag}>|<\\/BANKTRANLIST>|<\\/STMTRS>|<\\/CCSTMTRS>|$)`, 'gi');
  const out = [];
  let m;
  while ((m = re.exec(text))) out.push(m[1]);
  return out;
}

/**
 * @returns {{ account: { bankId: string, accountId: string, currency: string } | null,
 *   transactions: { fitid: string, date: string, amountCents: number, description: string, type: string }[],
 *   balance: { amountCents: number, date: string | null } | null, errors: string[] }}
 */
export function parseOFX(input) {
  const text = typeof input === 'string' ? input : decodeOFX(input);
  if (!/<OFX>/i.test(text)) throw new Error('O arquivo não parece ser um extrato OFX.');

  const accountBlock = /<(BANKACCTFROM|CCACCTFROM)>([\s\S]*?)(?:<\/\1>|<BANKTRANLIST>)/i.exec(text);
  const acct = accountBlock ? leafValues(accountBlock[2]) : {};
  const stmt = leafValues(text.split(/<BANKTRANLIST>/i)[0]);

  const transactions = [];
  const errors = [];
  blocks(text, 'STMTTRN').forEach((block, index) => {
    const v = leafValues(block);
    const date = parseOFXDate(v.DTPOSTED ?? v.DTUSER);
    const amountCents = parseMoney(v.TRNAMT, { decimal: v.TRNAMT?.includes(',') && !v.TRNAMT.includes('.') ? ',' : '.' });
    const description = [v.NAME, v.MEMO].filter(Boolean).filter((s, i, arr) => arr.indexOf(s) === i).join(' — ') || v.TRNTYPE || 'Sem descrição';
    if (!date || amountCents === null) {
      errors.push(`Lançamento ${index + 1}: ${!date ? 'data inválida' : 'valor inválido'}.`);
      return;
    }
    transactions.push({
      fitid: v.FITID ?? '',
      date,
      amountCents,
      description: description.replace(/\s+/g, ' ').slice(0, 140),
      type: (v.TRNTYPE ?? '').toUpperCase(),
    });
  });

  const ledger = /<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|<AVAILBAL>|<\/STMTRS>|$)/i.exec(text);
  const lv = ledger ? leafValues(ledger[1]) : {};
  const balanceCents = lv.BALAMT ? parseMoney(lv.BALAMT, { decimal: '.' }) : null;

  return {
    account: acct.ACCTID ? { bankId: acct.BANKID ?? '', accountId: acct.ACCTID, currency: stmt.CURDEF ?? 'BRL' } : null,
    transactions,
    balance: balanceCents === null ? null : { amountCents: balanceCents, date: parseOFXDate(lv.DTASOF) },
    errors,
  };
}
