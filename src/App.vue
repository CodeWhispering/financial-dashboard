<script setup>
import { computed, ref, watch } from 'vue';
import BalanceChart from './components/BalanceChart.vue';
import BudgetPanel from './components/BudgetPanel.vue';
import ImportDialog from './components/ImportDialog.vue';
import KpiCards from './components/KpiCards.vue';
import MonthsChart from './components/MonthsChart.vue';
import SettingsDialog from './components/SettingsDialog.vue';
import TransactionDialog from './components/TransactionDialog.vue';
import TransactionsTable from './components/TransactionsTable.vue';
import { categoryLabel } from './lib/categories.js';
import { exportCSV } from './lib/csv.js';
import { addMonths, monthLabel } from './lib/dates.js';
import { availableMonths, dailyBalance, expensesByCategory, monthSummary, monthlySeries } from './lib/stats.js';

const props = defineProps({ store: Object });
const { state } = props.store;

const category = ref('all');
const txDialog = ref(null);
const importDialog = ref(null);
const settingsDialog = ref(null);
const toast = ref({ text: '', undo: null });
let toastTimer;

function notify(text, undo = null) {
  toast.value = { text, undo };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = { text: '', undo: null }), undo ? 7000 : 4000);
}

const months = computed(() => availableMonths(state.transactions, state.today.slice(0, 7)));
const summary = computed(() => monthSummary(state.transactions, state.month));
const previousMonth = computed(() => addMonths(state.month, -1));
const previous = computed(() => monthSummary(state.transactions, previousMonth.value));
const byCategory = computed(() => expensesByCategory(state.transactions, state.month, state.budgets));
const points = computed(() => dailyBalance(state.transactions, state.month, state.today));
const series = computed(() => monthlySeries(state.transactions, state.month, 6));
const hasDemo = computed(() => state.transactions.some((t) => t.source === 'demo'));
const empty = computed(() => state.transactions.length === 0);

watch(
  () => state.month,
  () => (category.value = 'all'),
);

function goMonth(delta) {
  state.month = addMonths(state.month, delta);
}

function filterCategory(key) {
  category.value = key;
  document.getElementById('tx-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function onSave(t) {
  const isNew = !t.id;
  props.store.saveTransaction(t);
  if (isNew && t.date.slice(0, 7) !== state.month) state.month = t.date.slice(0, 7);
  notify(isNew ? 'Lançamento adicionado.' : 'Lançamento atualizado.');
}

function onDelete(t) {
  const removed = props.store.deleteTransaction(t.id);
  if (removed) notify(`“${removed.description}” excluído.`, () => props.store.restoreTransaction(removed));
}

function onImport(transactions, source) {
  const r = props.store.importTransactions(transactions, source);
  if (r.added && r.months.length && !r.months.includes(state.month)) state.month = r.months.at(-1);
  const dup = r.duplicates ? ` · ${r.duplicates} já ${r.duplicates === 1 ? 'existia' : 'existiam'} e ${r.duplicates === 1 ? 'foi ignorado' : 'foram ignorados'}` : '';
  notify(`${r.added} ${r.added === 1 ? 'lançamento importado' : 'lançamentos importados'}${dup}.`);
}

function onAddRule(rule, reply) {
  reply(props.store.addRule(rule));
}

function download() {
  const list = state.transactions.filter((t) => t.date.startsWith(state.month)).sort((a, b) => a.date.localeCompare(b.date));
  const blob = new Blob([exportCSV(list, categoryLabel)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: `lancamentos-${state.month}.csv` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify(`${list.length} lançamentos exportados.`);
}

function undoToast() {
  toast.value.undo?.();
  toast.value = { text: 'Desfeito.', undo: null };
}
</script>

<template>
  <div class="app">
    <header class="topbar">
      <a class="brand" href="./"><span class="brand__mark" aria-hidden="true"></span>caixa</a>
      <div v-if="!empty" class="month-nav" role="group" aria-label="Mês">
        <button type="button" class="icon-btn" aria-label="Mês anterior" @click="goMonth(-1)">‹</button>
        <label class="month-nav__label">
          <span class="sr-only">Escolher mês</span>
          <select v-model="state.month">
            <option v-if="!months.includes(state.month)" :value="state.month">{{ monthLabel(state.month) }}</option>
            <option v-for="m in months" :key="m" :value="m">{{ monthLabel(m) }}</option>
          </select>
        </label>
        <button type="button" class="icon-btn" aria-label="Próximo mês" @click="goMonth(1)">›</button>
      </div>
      <nav class="topbar__actions" aria-label="Ações">
        <button type="button" class="btn btn--primary" @click="txDialog.open(null, state.today)">+ Lançamento</button>
        <button type="button" class="btn" @click="importDialog.open()">Importar extrato</button>
        <button v-if="!empty" type="button" class="btn btn--ghost hide-sm" @click="download">Exportar CSV</button>
        <button type="button" class="btn btn--ghost" @click="settingsDialog.open('budgets')">Orçamento e regras</button>
      </nav>
    </header>

    <p v-if="state.saveError" class="alert" role="alert">O navegador não deixou salvar (armazenamento cheio ou bloqueado). As mudanças podem se perder ao fechar.</p>

    <div v-if="hasDemo" class="demo-banner" role="note">
      <span><strong>Dados de exemplo.</strong> Os lançamentos marcados como “exemplo” são fictícios, só para mostrar o painel.</span>
      <button type="button" class="btn btn--small" @click="store.clearDemo(); notify('Dados de exemplo removidos.')">Remover exemplo</button>
    </div>

    <main v-if="empty" class="welcome">
      <h1>Suas finanças em um painel, direto do extrato.</h1>
      <p>Importe o arquivo <strong>OFX</strong> ou <strong>CSV</strong> que o seu banco exporta, ou lance à mão. As categorias são sugeridas por regras que você pode ajustar, e nada sai do seu navegador.</p>
      <div class="welcome__actions">
        <button type="button" class="btn btn--primary" @click="importDialog.open()">Importar extrato</button>
        <button type="button" class="btn" @click="txDialog.open(null, state.today)">Lançar à mão</button>
        <button type="button" class="btn btn--ghost" @click="store.loadDemo()">Ver com dados de exemplo</button>
      </div>
    </main>

    <main v-else class="dashboard">
      <h1 class="sr-only">Finanças de {{ monthLabel(state.month) }}</h1>
      <KpiCards :current="summary" :previous="previous" :previous-label="monthLabel(previousMonth, { short: true })" />
      <BalanceChart class="area-balance" :points="points" :month-label="monthLabel(state.month)" />
      <BudgetPanel class="area-budget" :rows="byCategory" :total-expense="summary.expense" @filter="filterCategory" @edit-budgets="settingsDialog.open('budgets')" />
      <MonthsChart class="area-months" :series="series" :current="state.month" @select="state.month = $event" />
      <TransactionsTable
        class="area-tx"
        v-model:category="category"
        :transactions="state.transactions"
        :month="state.month"
        @edit="txDialog.open($event, state.today)"
        @delete="onDelete"
      />
    </main>

    <TransactionDialog ref="txDialog" @save="onSave" />
    <ImportDialog ref="importDialog" @import="onImport" />
    <SettingsDialog
      ref="settingsDialog"
      :budgets="state.budgets"
      :rules="state.rules"
      @set-budget="(k, v) => store.setBudget(k, v)"
      @add-rule="onAddRule"
      @remove-rule="store.removeRule($event)"
    />

    <div class="toast" :class="{ 'is-visible': toast.text }" role="status" aria-live="polite">
      <span>{{ toast.text }}</span>
      <button v-if="toast.undo" type="button" class="toast__undo" @click="undoToast">Desfazer</button>
    </div>
  </div>
</template>
