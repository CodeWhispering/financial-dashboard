<script setup>
// Receitas e despesas dos últimos 6 meses: barras agrupadas, duas séries
// (azul e laranja da paleta validada), legenda, dica por mês e tabela alternativa.
import { computed, ref } from 'vue';
import { useWidth } from '../composables.js';
import { monthLabel } from '../lib/dates.js';
import { formatAxis, formatBRL, formatSigned } from '../lib/money.js';
import { niceScale } from '../lib/stats.js';

const props = defineProps({ series: Array, current: String });
const emit = defineEmits(['select']);
const box = ref(null);
const width = useWidth(box);
const height = 220;
const pad = { top: 12, right: 8, bottom: 28, left: 64 };
const showTable = ref(false);
const hover = ref(null);

const scale = computed(() => niceScale(Math.max(...props.series.flatMap((m) => [m.income, m.expense]), 1), 4));
const band = computed(() => (width.value - pad.left - pad.right) / props.series.length);
const barW = computed(() => Math.min(28, (band.value - 18) / 2));
const y = (v) => pad.top + (1 - v / scale.value.max) * (height - pad.top - pad.bottom);
const x0 = (i) => pad.left + i * band.value + band.value / 2;

/** Barra com cantos arredondados só no topo (base reta no eixo). */
function bar(x, value) {
  const top = y(value);
  const base = y(0);
  const h = base - top;
  if (h <= 0.5) return '';
  const r = Math.min(4, h, barW.value / 2);
  const w = barW.value;
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`;
}
</script>

<template>
  <section class="panel chart" aria-labelledby="months-title">
    <header class="panel__head">
      <div>
        <h2 id="months-title">Últimos 6 meses</h2>
        <ul class="legend" aria-label="Legenda">
          <li><span class="swatch swatch--income" aria-hidden="true"></span>Receitas</li>
          <li><span class="swatch swatch--expense" aria-hidden="true"></span>Despesas</li>
        </ul>
      </div>
      <button type="button" class="link-btn" :aria-pressed="showTable" @click="showTable = !showTable">{{ showTable ? 'Ver gráfico' : 'Ver tabela' }}</button>
    </header>

    <div v-show="!showTable" ref="box" class="chart__box">
      <svg :width="width" :height="height" role="img" aria-label="Receitas e despesas dos últimos seis meses" @mouseleave="hover = null">
        <g class="grid">
          <g v-for="t in scale.ticks" :key="t">
            <line :x1="pad.left" :x2="width - pad.right" :y1="y(t)" :y2="y(t)" :class="{ 'is-zero': t === 0 }" />
            <text :x="pad.left - 10" :y="y(t)" dy="0.32em" text-anchor="end">{{ formatAxis(t) }}</text>
          </g>
        </g>
        <g v-for="(m, i) in series" :key="m.month" class="group" :class="{ 'is-current': m.month === current, 'is-dim': hover !== null && hover !== i }">
          <rect
            class="hit"
            :x="pad.left + i * band"
            :y="pad.top"
            :width="band"
            :height="height - pad.top - pad.bottom"
            @mouseenter="hover = i"
            @click="emit('select', m.month)"
          />
          <path :d="bar(x0(i) - barW - 1, m.income)" class="bar bar--income" />
          <path :d="bar(x0(i) + 1, m.expense)" class="bar bar--expense" />
          <text :x="x0(i)" :y="height - 8" text-anchor="middle" class="axis-label">{{ monthLabel(m.month, { short: true }) }}</text>
        </g>
      </svg>
      <div v-if="hover !== null" class="tooltip" :style="{ left: `${Math.min(x0(hover) + barW + 8, width - 200)}px`, top: '16px' }">
        <strong>{{ monthLabel(series[hover].month) }}</strong>
        <span><span class="swatch swatch--income" aria-hidden="true"></span>Receitas: {{ formatBRL(series[hover].income) }}</span>
        <span><span class="swatch swatch--expense" aria-hidden="true"></span>Despesas: {{ formatBRL(series[hover].expense) }}</span>
        <span class="muted">Saldo: {{ formatSigned(series[hover].income - series[hover].expense) }}</span>
        <span class="muted small">Clique para ver o mês</span>
      </div>
    </div>

    <div v-if="showTable" class="table-wrap">
      <table class="data-table">
        <caption class="sr-only">Receitas e despesas por mês</caption>
        <thead><tr><th scope="col">Mês</th><th scope="col" class="num">Receitas</th><th scope="col" class="num">Despesas</th><th scope="col" class="num">Saldo</th></tr></thead>
        <tbody>
          <tr v-for="m in series" :key="m.month">
            <td>{{ monthLabel(m.month) }}</td>
            <td class="num">{{ formatBRL(m.income) }}</td>
            <td class="num">{{ formatBRL(m.expense) }}</td>
            <td class="num">{{ formatSigned(m.income - m.expense) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
