<script setup>
import { reactive, ref } from 'vue';
import { categoriesFor, categoryLabel, CATEGORIES } from '../lib/categories.js';
import { formatBRL, parseMoney } from '../lib/money.js';

const props = defineProps({ budgets: Object, rules: Array });
const emit = defineEmits(['set-budget', 'add-rule', 'remove-rule']);
const dialog = ref(null);
const tab = ref('budgets');
const drafts = reactive({});
const budgetErrors = reactive({});
const rule = reactive({ match: '', category: 'mercado' });
const ruleMessage = ref('');
const ruleError = ref('');

function open(which = 'budgets') {
  tab.value = which;
  for (const c of categoriesFor('expense')) {
    drafts[c.key] = props.budgets[c.key] ? (props.budgets[c.key] / 100).toFixed(2).replace('.', ',') : '';
    budgetErrors[c.key] = '';
  }
  ruleMessage.value = '';
  ruleError.value = '';
  dialog.value.showModal();
}
defineExpose({ open });

function saveBudget(key) {
  const text = drafts[key].trim();
  const cents = text ? parseMoney(text) : 0;
  if (cents === null || cents < 0) {
    budgetErrors[key] = 'Valor inválido';
    return;
  }
  budgetErrors[key] = '';
  emit('set-budget', key, cents);
  drafts[key] = cents ? (cents / 100).toFixed(2).replace('.', ',') : '';
}

function addRule() {
  ruleMessage.value = '';
  ruleError.value = '';
  emit('add-rule', { ...rule }, (result) => {
    if (result.error) ruleError.value = result.error;
    else {
      ruleMessage.value = result.changed ? `Regra criada e aplicada a ${result.changed} ${result.changed === 1 ? 'lançamento importado' : 'lançamentos importados'}.` : 'Regra criada.';
      rule.match = '';
    }
  });
}
</script>

<template>
  <dialog ref="dialog" class="dialog dialog--wide" aria-labelledby="settings-title" @click.self="dialog.close()">
    <header class="dialog__head">
      <h2 id="settings-title">Orçamento e regras</h2>
      <button type="button" class="icon-btn" aria-label="Fechar" @click="dialog.close()">×</button>
    </header>
    <div class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="tab === 'budgets'" @click="tab = 'budgets'">Orçamento mensal</button>
      <button type="button" role="tab" :aria-selected="tab === 'rules'" @click="tab = 'rules'">Regras de categoria</button>
    </div>

    <div v-if="tab === 'budgets'" role="tabpanel" class="settings-body">
      <p class="muted small">Limite de gasto por mês em cada categoria. Deixe vazio para não acompanhar.</p>
      <ul class="budget-form">
        <li v-for="c in categoriesFor('expense')" :key="c.key">
          <label :for="`b-${c.key}`">{{ c.label }}</label>
          <input :id="`b-${c.key}`" v-model="drafts[c.key]" type="text" inputmode="decimal" placeholder="sem limite" :aria-invalid="!!budgetErrors[c.key]" @change="saveBudget(c.key)" @keydown.enter.prevent="saveBudget(c.key)" />
          <small class="error">{{ budgetErrors[c.key] }}</small>
        </li>
      </ul>
    </div>

    <div v-else role="tabpanel" class="settings-body">
      <p class="muted small">Quando a descrição de um lançamento importado contém o texto, ele vai para a categoria. Suas regras vêm antes das regras prontas.</p>
      <form class="rule-form" novalidate @submit.prevent="addRule">
        <label class="field">
          <span>Se a descrição contém</span>
          <input v-model="rule.match" type="text" maxlength="60" placeholder="ex.: padaria são joão" :aria-invalid="!!ruleError" aria-describedby="rule-error" />
        </label>
        <label class="field">
          <span>Categoria</span>
          <select v-model="rule.category">
            <option v-for="c in CATEGORIES" :key="c.key" :value="c.key">{{ c.label }}</option>
          </select>
        </label>
        <button type="submit" class="btn btn--primary">Adicionar regra</button>
      </form>
      <p id="rule-error" class="error" role="alert">{{ ruleError }}</p>
      <p class="ok-message" role="status">{{ ruleMessage }}</p>
      <ul class="rules">
        <li v-for="r in rules" :key="r.match">
          <span>“{{ r.match }}” → <strong>{{ categoryLabel(r.category) }}</strong></span>
          <button type="button" class="link-btn" @click="emit('remove-rule', r.match)">remover</button>
        </li>
        <li v-if="!rules.length" class="muted">Nenhuma regra sua ainda.</li>
      </ul>
    </div>
    <footer class="dialog__foot">
      <span class="muted small">Total orçado: {{ formatBRL(Object.values(budgets).reduce((a, b) => a + b, 0)) }}</span>
      <button type="button" class="btn" @click="dialog.close()">Fechar</button>
    </footer>
  </dialog>
</template>
