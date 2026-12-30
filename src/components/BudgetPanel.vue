<script setup>
// Despesas por categoria contra o orçamento: barras horizontais ordenadas,
// marcador do limite e aviso com ícone + texto quando passa (nunca só cor).
import { computed, ref } from 'vue';
import { formatBRL } from '../lib/money.js';

const props = defineProps({ rows: Array, totalExpense: Number });
const emit = defineEmits(['filter', 'edit-budgets']);
const max = computed(() => Math.max(1, ...props.rows.map((r) => Math.max(r.spent, r.budget ?? 0))));
const LIMIT = 6;
const expanded = ref(false);
const shown = computed(() => (expanded.value ? props.rows : props.rows.slice(0, LIMIT)));
const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 });

function status(row) {
  if (!row.budget) return null;
  if (row.ratio > 1) return { tone: 'over', text: `${formatBRL(row.spent - row.budget)} acima` };
  if (row.ratio >= 0.85) return { tone: 'near', text: `${pct.format(row.ratio)} do limite` };
  return { tone: 'ok', text: `restam ${formatBRL(row.budget - row.spent)}` };
}
</script>

<template>
  <section class="panel budget" aria-labelledby="budget-title">
    <header class="panel__head">
      <div>
        <h2 id="budget-title">Despesas por categoria</h2>
        <p class="panel__sub">Barra = gasto no mês · traço = orçamento</p>
      </div>
      <button type="button" class="link-btn" @click="emit('edit-budgets')">Definir orçamento</button>
    </header>
    <p v-if="!rows.length" class="chart__empty">Nenhuma despesa neste mês.</p>
    <ul v-else class="budget__list">
      <li v-for="row in shown" :key="row.key">
        <button type="button" class="budget__row" :aria-label="`Filtrar lançamentos de ${row.label}`" @click="emit('filter', row.key)">
          <span class="budget__name">{{ row.label }}</span>
          <span class="budget__value">
            {{ formatBRL(row.spent) }}<span v-if="row.budget" class="muted"> / {{ formatBRL(row.budget) }}</span>
          </span>
          <span class="budget__track" aria-hidden="true">
            <span class="budget__bar" :style="{ width: `${(row.spent / max) * 100}%` }"></span>
            <span v-if="row.budget" class="budget__limit" :style="{ left: `${(row.budget / max) * 100}%` }"></span>
          </span>
          <span v-if="status(row)" class="budget__status" :class="`is-${status(row).tone}`">
            <span v-if="status(row).tone === 'over'" aria-hidden="true">⚠ </span>{{ status(row).text }}
          </span>
          <span v-else class="budget__status muted">{{ totalExpense ? pct.format(row.spent / totalExpense) : '' }} das despesas</span>
        </button>
      </li>
    </ul>
    <button v-if="rows.length > LIMIT" type="button" class="link-btn budget__more" :aria-expanded="expanded" @click="expanded = !expanded">
      {{ expanded ? 'Mostrar menos' : `Mostrar todas (${rows.length})` }}
    </button>
  </section>
</template>
