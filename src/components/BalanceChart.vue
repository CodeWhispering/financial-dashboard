<script setup>
// Saldo acumulado no mês: uma série, linha de 2 px, eixo zero destacado,
// mira com dica ao passar o mouse e tabela alternativa.
import { computed, ref } from 'vue';
import { useWidth } from '../composables.js';
import { shortDate } from '../lib/dates.js';
import { formatAxis, formatBRL, formatSigned } from '../lib/money.js';
import { niceRange } from '../lib/stats.js';

const props = defineProps({ points: Array, monthLabel: String });
const box = ref(null);
const width = useWidth(box);
const height = 220;
const pad = { top: 12, right: 16, bottom: 28, left: 64 };
const showTable = ref(false);
const hover = ref(null);

const scale = computed(() => {
  const values = props.points.map((p) => p.balance);
  return niceRange(Math.min(0, ...values), Math.max(0, ...values), 4);
});
const days = computed(() => Math.max(props.points.length, 2));
const x = (i) => pad.left + (i / (days.value - 1)) * (width.value - pad.left - pad.right);
const y = (v) => pad.top + (1 - (v - scale.value.min) / (scale.value.max - scale.value.min)) * (height - pad.top - pad.bottom);
const path = computed(() => props.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join(''));
const xTicks = computed(() => {
  const n = props.points.length;
  if (!n) return [];
  const step = n > 20 ? 7 : n > 10 ? 5 : 1;
  const list = [];
  for (let i = 0; i < n; i += step) list.push(i);
  // o último dia sempre aparece; se ficar colado no tique anterior, substitui
  if (list.at(-1) !== n - 1) {
    if (n - 1 - list.at(-1) < step / 2 + 1 && list.length > 1) list.pop();
    list.push(n - 1);
  }
  return list;
});

function onMove(e) {
  if (!props.points.length) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const i = Math.round(((px - pad.left) / (width.value - pad.left - pad.right)) * (days.value - 1));
  hover.value = Math.max(0, Math.min(props.points.length - 1, i));
}
const last = computed(() => props.points.at(-1));
</script>

<template>
  <section class="panel chart" aria-labelledby="balance-title">
    <header class="panel__head">
      <div>
        <h2 id="balance-title">Saldo acumulado no mês</h2>
        <p class="panel__sub">{{ last ? `${formatBRL(last.balance)} em ${shortDate(last.date)}` : 'Sem dias para mostrar' }}</p>
      </div>
      <button type="button" class="link-btn" :aria-pressed="showTable" @click="showTable = !showTable">{{ showTable ? 'Ver gráfico' : 'Ver tabela' }}</button>
    </header>

    <div v-show="!showTable" ref="box" class="chart__box">
      <svg
        v-if="points.length"
        :width="width"
        :height="height"
        role="img"
        :aria-label="`Saldo acumulado em ${monthLabel}: termina em ${formatBRL(last.balance)}`"
        @mousemove="onMove"
        @mouseleave="hover = null"
      >
        <g class="grid">
          <g v-for="t in scale.ticks" :key="t">
            <line :x1="pad.left" :x2="width - pad.right" :y1="y(t)" :y2="y(t)" :class="{ 'is-zero': t === 0 }" />
            <text :x="pad.left - 10" :y="y(t)" dy="0.32em" text-anchor="end">{{ formatAxis(t) }}</text>
          </g>
          <text v-for="i in xTicks" :key="`x${i}`" :x="x(i)" :y="height - 8" text-anchor="middle">{{ shortDate(points[i].date) }}</text>
        </g>
        <path :d="path" class="line" />
        <circle :cx="x(points.length - 1)" :cy="y(last.balance)" r="4.5" class="dot" />
        <g v-if="hover !== null" class="crosshair">
          <line :x1="x(hover)" :x2="x(hover)" :y1="pad.top" :y2="height - pad.bottom" />
          <circle :cx="x(hover)" :cy="y(points[hover].balance)" r="5" class="dot" />
        </g>
      </svg>
      <p v-else class="chart__empty">O mês ainda não começou.</p>
      <div
        v-if="hover !== null"
        class="tooltip"
        :style="{ left: `${Math.min(x(hover) + 12, width - 190)}px`, top: `${Math.max(y(points[hover].balance) - 70, 0)}px` }"
      >
        <strong>{{ shortDate(points[hover].date) }}</strong>
        <span>Saldo: {{ formatBRL(points[hover].balance) }}</span>
        <span class="muted">No dia: {{ formatSigned(points[hover].delta) }}</span>
      </div>
    </div>

    <div v-if="showTable" class="table-wrap">
      <table class="data-table">
        <caption class="sr-only">Saldo acumulado por dia em {{ monthLabel }}</caption>
        <thead><tr><th scope="col">Dia</th><th scope="col" class="num">Movimento</th><th scope="col" class="num">Saldo</th></tr></thead>
        <tbody>
          <tr v-for="p in points.filter((p) => p.delta !== 0)" :key="p.day">
            <td>{{ shortDate(p.date) }}</td>
            <td class="num">{{ formatSigned(p.delta) }}</td>
            <td class="num">{{ formatBRL(p.balance) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
