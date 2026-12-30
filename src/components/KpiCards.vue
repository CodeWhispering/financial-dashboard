<script setup>
import { computed } from 'vue';
import { formatBRL } from '../lib/money.js';
import { change } from '../lib/stats.js';

const props = defineProps({ current: Object, previous: Object, previousLabel: String });

const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 });

const cards = computed(() => [
  { key: 'income', label: 'Receitas', value: props.current.income, delta: change(props.current.income, props.previous.income), goodWhenUp: true },
  { key: 'expense', label: 'Despesas', value: props.current.expense, delta: change(props.current.expense, props.previous.expense), goodWhenUp: false },
  { key: 'balance', label: 'Saldo do mês', value: props.current.balance, delta: null },
]);

function deltaText(card) {
  if (card.delta === null) return 'sem mês anterior para comparar';
  if (Math.abs(card.delta) < 0.005) return `igual a ${props.previousLabel}`;
  return `${card.delta > 0 ? '▲' : '▼'} ${pct.format(Math.abs(card.delta))} vs. ${props.previousLabel}`;
}

function deltaTone(card) {
  if (card.delta === null || Math.abs(card.delta) < 0.005) return 'neutral';
  return card.delta > 0 === card.goodWhenUp ? 'good' : 'bad';
}
</script>

<template>
  <section class="kpis" aria-label="Resumo do mês">
    <article v-for="card in cards" :key="card.key" class="kpi" :class="`kpi--${card.key}`">
      <h2 class="kpi__label">
        <span v-if="card.key !== 'balance'" class="swatch" :class="`swatch--${card.key}`" aria-hidden="true"></span>
        {{ card.label }}
      </h2>
      <p class="kpi__value" :class="{ 'is-negative': card.key === 'balance' && card.value < 0 }">{{ formatBRL(card.value) }}</p>
      <p v-if="card.key !== 'balance'" class="kpi__delta" :class="`is-${deltaTone(card)}`">{{ deltaText(card) }}</p>
      <p v-else class="kpi__delta" :class="current.balance >= 0 ? 'is-good' : 'is-bad'">
        {{ current.balance >= 0 ? 'Sobrou' : 'Faltou' }} {{ current.income ? pct.format(Math.abs(current.balance) / current.income) : '' }}{{ current.income ? ' das receitas' : '' }}
      </p>
    </article>
  </section>
</template>
