// Datas 'AAAA-MM-DD' e meses 'AAAA-MM', no calendário local.

const pad = (n) => String(n).padStart(2, '0');
export const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function toISODate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isValidISODate(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? ''));
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return toISODate(d) === text;
}

/** "25/12/2026", "25/12/26", "2026-12-25" → '2026-12-25' (ou null) */
export function parseDate(text) {
  const s = String(text ?? '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return isValidISODate(`${m[1]}-${m[2]}-${m[3]}`) ? `${m[1]}-${m[2]}-${m[3]}` : null;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    const iso = `${year}-${pad(m[2])}-${pad(m[1])}`;
    return isValidISODate(iso) ? iso : null;
  }
  return null;
}

export const monthOf = (iso) => iso.slice(0, 7);

export function addMonths(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** '2026-12' → 'dezembro de 2026'; curto: 'dez/26' */
export function monthLabel(month, { short = false } = {}) {
  const [y, m] = month.split('-').map(Number);
  return short ? `${MONTH_NAMES[m - 1].slice(0, 3)}/${String(y).slice(2)}` : `${MONTH_NAMES[m - 1]} de ${y}`;
}

/** '2026-12-05' → '05/12' */
export function shortDate(iso) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}
