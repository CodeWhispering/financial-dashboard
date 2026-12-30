// Dados de exemplo: seis meses de um orçamento doméstico inventado.
// Sempre marcados com source 'demo', para a tela avisar e para dar para removê-los de uma vez.

import { addMonths, daysInMonth } from './dates.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {string} today 'AAAA-MM-DD' — o mês atual vai só até hoje
 */
export function demoTransactions(today, seed = 42) {
  const rnd = mulberry32(seed);
  const between = (min, max) => Math.round((min + rnd() * (max - min)) * 100);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const out = [];
  let n = 0;
  const current = today.slice(0, 7);
  const add = (month, day, description, amountCents, category) => {
    const d = Math.min(day, daysInMonth(month));
    const date = `${month}-${String(d).padStart(2, '0')}`;
    if (date > today) return;
    out.push({ id: `demo-${++n}`, date, description, amountCents, category, source: 'demo' });
  };

  for (let i = -5; i <= 0; i++) {
    const m = addMonths(current, i);
    add(m, 5, 'Salário — Empresa Exemplo Ltda', 520000, 'salario');
    add(m, 8, 'Aluguel', -165000, 'moradia');
    add(m, 10, 'Energia elétrica', -between(140, 210), 'contas');
    add(m, 12, 'Internet fibra', -9990, 'contas');
    add(m, 15, 'Streaming de vídeo', -3990, 'assinaturas');
    add(m, 15, 'Streaming de música', -2190, 'assinaturas');
    add(m, 20, 'Mensalidade curso de inglês', -32000, 'educacao');
    for (const day of [3, 10, 17, 24]) add(m, day + Math.floor(rnd() * 3), pick(['Supermercado Bairro', 'Hortifruti Central', 'Atacadão do Centro']), -between(120, 380), 'mercado');
    for (let k = 0; k < 6; k++) add(m, 1 + Math.floor(rnd() * 28), pick(['Corrida de app', 'Posto Avenida — combustível', 'Estacionamento shopping']), -between(18, 160), 'transporte');
    for (let k = 0; k < 5; k++) add(m, 1 + Math.floor(rnd() * 28), pick(['Restaurante por quilo', 'Delivery pizzaria', 'Padaria da esquina']), -between(25, 95), 'alimentacao');
    if (rnd() > 0.35) add(m, 1 + Math.floor(rnd() * 28), pick(['Cinema', 'Ingresso show', 'Loja de jogos']), -between(40, 220), 'lazer');
    if (rnd() > 0.5) add(m, 1 + Math.floor(rnd() * 28), 'Drogaria — medicamentos', -between(30, 140), 'saude');
    if (rnd() > 0.4) add(m, 18 + Math.floor(rnd() * 8), 'Projeto freelance — site', between(800, 2200), 'freelance');
    add(m, 28, 'Rendimento poupança', between(15, 40), 'rendimentos');
    add(m, 2, 'Tarifa pacote de serviços', -3290, 'tarifas');
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const DEMO_BUDGETS = {
  mercado: 120000,
  transporte: 50000,
  alimentacao: 30000,
  lazer: 25000,
  assinaturas: 7000,
  contas: 32000,
};
