<script setup>
import { computed, ref, watch } from 'vue';
import { CATEGORIES, categoryLabel } from '../lib/categories.js';
import { shortDate } from '../lib/dates.js';
import { formatSigned } from '../lib/money.js';
import { filterTransactions, sortTransactions } from '../lib/model.js';

const props = defineProps({ transactions: Array, month: String, category: String });
const emit = defineEmits(['edit', 'delete', 'update:category']);

const kind = ref('all');
const query = ref('');
const sort = ref({ key: 'date', dir: 'desc' });
const page = ref(1);
const PAGE = 25;

const filtered = computed(() =>
  sortTransactions(filterTransactions(props.transactions, { month: props.month, category: props.category, kind: kind.value, query: query.value }), sort.value.key, sort.value.dir),
);
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE)));
const visible = computed(() => filtered.value.slice((page.value - 1) * PAGE, page.value * PAGE));
const total = computed(() => filtered.value.reduce((s, t) => s + t.amountCents, 0));
watch([() => props.month, () => props.category, kind, query], () => (page.value = 1));

function sortBy(key) {
  sort.value = sort.value.key === key ? { key, dir: sort.value.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'description' ? 'asc' : 'desc' };
}
const ariaSort = (key) => (sort.value.key === key ? (sort.value.dir === 'asc' ? 'ascending' : 'descending') : 'none');
const SOURCE = { ofx: 'OFX', csv: 'CSV', demo: 'exemplo' };
</script>

<template>
  <section class="panel transactions" aria-labelledby="tx-title">
    <header class="panel__head">
      <div>
        <h2 id="tx-title">Lançamentos</h2>
        <p class="panel__sub" aria-live="polite">{{ filtered.length }} {{ filtered.length === 1 ? 'lançamento' : 'lançamentos' }} · total {{ formatSigned(total) }}</p>
      </div>
    </header>

    <div class="filters">
      <label class="field field--search">
        <span class="sr-only">Buscar lançamentos</span>
        <input v-model="query" type="search" placeholder="Buscar descrição ou categoria" />
      </label>
      <label class="field">
        <span class="sr-only">Tipo</span>
        <select v-model="kind">
          <option value="all">Receitas e despesas</option>
          <option value="income">Só receitas</option>
          <option value="expense">Só despesas</option>
        </select>
      </label>
      <label class="field">
        <span class="sr-only">Categoria</span>
        <select :value="category" @change="emit('update:category', $event.target.value)">
          <option value="all">Todas as categorias</option>
          <option v-for="c in CATEGORIES" :key="c.key" :value="c.key">{{ c.label }}</option>
        </select>
      </label>
    </div>

    <div class="table-wrap">
      <table class="data-table data-table--tx">
        <caption class="sr-only">Lançamentos do mês</caption>
        <thead>
          <tr>
            <th scope="col" :aria-sort="ariaSort('date')"><button type="button" class="sort-btn" @click="sortBy('date')">Data</button></th>
            <th scope="col" :aria-sort="ariaSort('description')"><button type="button" class="sort-btn" @click="sortBy('description')">Descrição</button></th>
            <th scope="col" class="hide-sm">Categoria</th>
            <th scope="col" class="num" :aria-sort="ariaSort('amount')"><button type="button" class="sort-btn" @click="sortBy('amount')">Valor</button></th>
            <th scope="col"><span class="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in visible" :key="t.id">
            <td class="date">{{ shortDate(t.date) }}</td>
            <td class="desc">
              <span class="desc__text">{{ t.description }}</span>
              <span class="desc__meta">
                <span class="show-sm">{{ categoryLabel(t.category) }}</span>
                <span v-if="SOURCE[t.source]" class="badge" :class="{ 'badge--demo': t.source === 'demo' }">{{ SOURCE[t.source] }}</span>
              </span>
            </td>
            <td class="hide-sm"><button type="button" class="cat-btn" @click="emit('update:category', t.category)">{{ categoryLabel(t.category) }}</button></td>
            <td class="num amount" :class="t.amountCents > 0 ? 'is-income' : 'is-expense'">{{ formatSigned(t.amountCents) }}</td>
            <td class="actions">
              <button type="button" class="icon-btn" :aria-label="`Editar ${t.description}`" @click="emit('edit', t)">✎</button>
              <button type="button" class="icon-btn icon-btn--danger" :aria-label="`Excluir ${t.description}`" @click="emit('delete', t)">×</button>
            </td>
          </tr>
          <tr v-if="!visible.length">
            <td colspan="5" class="empty-row">Nenhum lançamento com esses filtros.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <nav v-if="pages > 1" class="pager" aria-label="Páginas">
      <button type="button" class="btn btn--small" :disabled="page === 1" @click="page--">Anterior</button>
      <span>Página {{ page }} de {{ pages }}</span>
      <button type="button" class="btn btn--small" :disabled="page === pages" @click="page++">Próxima</button>
    </nav>
  </section>
</template>
