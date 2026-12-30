<script setup>
import { computed, nextTick, reactive, ref } from 'vue';
import { categoriesFor } from '../lib/categories.js';
import { parseMoney } from '../lib/money.js';
import { validateTransaction } from '../lib/model.js';

const emit = defineEmits(['save']);
const dialog = ref(null);
const form = reactive({ id: null, kind: 'expense', date: '', description: '', amount: '', category: 'outros' });
const errors = ref({});
const options = computed(() => categoriesFor(form.kind));

async function open(t, today) {
  Object.assign(form, t
    ? { id: t.id, kind: t.amountCents > 0 ? 'income' : 'expense', date: t.date, description: t.description, amount: (Math.abs(t.amountCents) / 100).toFixed(2).replace('.', ','), category: t.category }
    : { id: null, kind: 'expense', date: today, description: '', amount: '', category: 'mercado' });
  errors.value = {};
  dialog.value.showModal();
  await nextTick();
  dialog.value.querySelector('#tx-description').focus();
}
defineExpose({ open });

function setKind(kind) {
  form.kind = kind;
  if (!options.value.some((c) => c.key === form.category)) form.category = options.value[0].key;
}

function submit() {
  const cents = parseMoney(form.amount);
  const amountCents = cents === null ? NaN : Math.abs(cents) * (form.kind === 'income' ? 1 : -1);
  const t = { id: form.id, date: form.date, description: form.description.trim(), amountCents, category: form.category };
  errors.value = validateTransaction(t);
  if (cents === null && form.amount.trim()) errors.value.amount = 'Use números, como 1.234,56.';
  if (Object.keys(errors.value).length) {
    nextTick(() => dialog.value.querySelector('[aria-invalid="true"]')?.focus());
    return;
  }
  emit('save', t);
  dialog.value.close();
}
</script>

<template>
  <dialog ref="dialog" class="dialog" aria-labelledby="tx-dialog-title" @click.self="dialog.close()">
    <form novalidate @submit.prevent="submit">
      <header class="dialog__head">
        <h2 id="tx-dialog-title">{{ form.id ? 'Editar lançamento' : 'Novo lançamento' }}</h2>
        <button type="button" class="icon-btn" aria-label="Fechar" @click="dialog.close()">×</button>
      </header>
      <div class="segmented" role="radiogroup" aria-label="Tipo">
        <button type="button" role="radio" :aria-checked="form.kind === 'expense'" @click="setKind('expense')">Despesa</button>
        <button type="button" role="radio" :aria-checked="form.kind === 'income'" @click="setKind('income')">Receita</button>
      </div>
      <div class="form-grid">
        <label class="field field--wide">
          <span>Descrição</span>
          <input id="tx-description" v-model="form.description" type="text" maxlength="160" :aria-invalid="!!errors.description" aria-describedby="err-description" />
          <small id="err-description" class="error">{{ errors.description }}</small>
        </label>
        <label class="field">
          <span>Valor (R$)</span>
          <input v-model="form.amount" type="text" inputmode="decimal" placeholder="0,00" :aria-invalid="!!errors.amount" aria-describedby="err-amount" />
          <small id="err-amount" class="error">{{ errors.amount }}</small>
        </label>
        <label class="field">
          <span>Data</span>
          <input v-model="form.date" type="date" :aria-invalid="!!errors.date" aria-describedby="err-date" />
          <small id="err-date" class="error">{{ errors.date }}</small>
        </label>
        <label class="field field--wide">
          <span>Categoria</span>
          <select v-model="form.category" :aria-invalid="!!errors.category">
            <option v-for="c in options" :key="c.key" :value="c.key">{{ c.label }}</option>
          </select>
        </label>
      </div>
      <footer class="dialog__foot">
        <button type="button" class="btn" @click="dialog.close()">Cancelar</button>
        <button type="submit" class="btn btn--primary">Salvar</button>
      </footer>
    </form>
  </dialog>
</template>
