// Dinheiro sempre em centavos (inteiros): nada de 0,1 + 0,2 = 0,30000000000000004.

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

/** 123456 → "R$ 1.234,56" */
export function formatBRL(cents) {
  return brl.format((cents ?? 0) / 100);
}

/** Sinal explícito: "+ R$ 10,00" / "− R$ 10,00" */
export function formatSigned(cents) {
  if (!cents) return formatBRL(0);
  return `${cents > 0 ? '+' : '−'} ${formatBRL(Math.abs(cents))}`;
}

/** Rótulo curto para eixos: "R$ 12 mil" */
export function formatAxis(cents) {
  const value = Math.abs(cents) / 100;
  const sign = cents < 0 ? '−' : '';
  if (value < 1000) return `${sign}R$ ${Math.round(value)}`;
  return `${sign}R$ ${compact.format(value).replace(/\s?mil$/, ' mil')}`;
}

/**
 * Texto → centavos. Entende "1.234,56", "-1.234,56", "R$ 10", "(50,00)" (negativo)
 * e, com decimal: '.', o formato dos arquivos OFX ("-1234.56").
 * @param {'auto' | ',' | '.'} decimal
 * @returns {number | null}
 */
export function parseMoney(text, { decimal = 'auto' } = {}) {
  let s = String(text ?? '').trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/R\$|\s| /g, '');
  if (s.startsWith('-') || s.startsWith('−')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) s = s.slice(1);
  if (s.endsWith('-')) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  let sep = decimal;
  if (sep === 'auto') {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma !== -1 && lastDot !== -1) sep = lastComma > lastDot ? ',' : '.';
    else if (lastComma !== -1) sep = ',';
    else if (lastDot !== -1) sep = /^\d{1,3}(\.\d{3})+$/.test(s) ? 'none' : '.';
    else sep = 'none';
  }
  let intPart = s;
  let fracPart = '';
  if (sep === ',' || sep === '.') {
    const i = s.lastIndexOf(sep);
    if (i !== -1) {
      intPart = s.slice(0, i);
      fracPart = s.slice(i + 1);
    }
  }
  const thousands = sep === ',' ? '.' : ',';
  intPart = intPart.split(sep === 'none' ? '.' : thousands).join('');
  if (sep === 'none') intPart = intPart.replace(/,/g, '');
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(fracPart) || fracPart.length > 2) return null;
  const cents = Number(intPart || '0') * 100 + Number((fracPart + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}
