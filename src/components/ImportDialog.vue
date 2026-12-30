<script setup>
// Importação de extrato: lê o arquivo, mostra o que foi encontrado e só grava ao confirmar.
import { computed, ref } from 'vue';
import { importCSV } from '../lib/csv.js';
import { shortDate } from '../lib/dates.js';
import { formatSigned } from '../lib/money.js';
import { parseOFX } from '../lib/ofx.js';

const emit = defineEmits(['import']);
const dialog = ref(null);
const result = ref(null);
const error = ref('');
const fileName = ref('');
const dragging = ref(false);
const MAX_BYTES = 10 * 1024 * 1024;

function open() {
  result.value = null;
  error.value = '';
  fileName.value = '';
  dialog.value.showModal();
}
defineExpose({ open, readFile });

async function readFile(file) {
  error.value = '';
  result.value = null;
  fileName.value = file?.name ?? '';
  if (!file) return;
  if (file.size > MAX_BYTES) {
    error.value = 'Arquivo grande demais (limite de 10 MB).';
    return;
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isOFX = /\.(ofx|qfx)$/i.test(file.name) || new TextDecoder('latin1').decode(bytes.subarray(0, 300)).includes('OFX');
    if (isOFX) {
      const r = parseOFX(bytes);
      result.value = { source: 'ofx', transactions: r.transactions, errors: r.errors, account: r.account };
    } else {
      const text = new TextDecoder('utf-8').decode(bytes);
      // Excel em português costuma salvar CSV em Windows-1252
      const decoded = text.includes('�') ? new TextDecoder('windows-1252').decode(bytes) : text;
      const r = importCSV(decoded);
      result.value = { source: 'csv', transactions: r.transactions, errors: r.errors, account: null };
    }
    if (!result.value.transactions.length) error.value = 'Nenhum lançamento encontrado no arquivo.';
  } catch (e) {
    error.value = e.message || 'Não foi possível ler o arquivo.';
    result.value = null;
  }
}

const summary = computed(() => {
  const list = result.value?.transactions ?? [];
  const dates = list.map((t) => t.date).sort();
  return {
    count: list.length,
    income: list.filter((t) => t.amountCents > 0).reduce((s, t) => s + t.amountCents, 0),
    expense: list.filter((t) => t.amountCents < 0).reduce((s, t) => s + t.amountCents, 0),
    from: dates[0],
    to: dates.at(-1),
  };
});

function confirm() {
  emit('import', result.value.transactions, result.value.source);
  dialog.value.close();
}
function onDrop(e) {
  dragging.value = false;
  readFile(e.dataTransfer.files[0]);
}
</script>

<template>
  <dialog ref="dialog" class="dialog dialog--wide" aria-labelledby="import-title" @click.self="dialog.close()">
    <header class="dialog__head">
      <h2 id="import-title">Importar extrato</h2>
      <button type="button" class="icon-btn" aria-label="Fechar" @click="dialog.close()">×</button>
    </header>
    <label class="dropzone" :class="{ 'is-over': dragging }" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop">
      <input type="file" accept=".ofx,.qfx,.csv,text/csv" class="sr-only" data-testid="import-file" @change="readFile($event.target.files[0]); $event.target.value = ''" />
      <strong>{{ fileName || 'Escolha ou arraste o arquivo' }}</strong>
      <span>OFX (o "salvar extrato" do banco) ou CSV com colunas de data, descrição e valor. O arquivo é lido só no seu navegador.</span>
    </label>

    <p v-if="error" class="alert" role="alert">{{ error }}</p>

    <div v-if="result && result.transactions.length" class="import-preview">
      <dl class="import-summary">
        <div><dt>Lançamentos</dt><dd>{{ summary.count }}</dd></div>
        <div><dt>Período</dt><dd>{{ shortDate(summary.from) }} a {{ shortDate(summary.to) }}</dd></div>
        <div><dt>Entradas</dt><dd>{{ formatSigned(summary.income) }}</dd></div>
        <div><dt>Saídas</dt><dd>{{ formatSigned(summary.expense) }}</dd></div>
      </dl>
      <p v-if="result.account" class="muted small">Conta {{ result.account.accountId }}{{ result.account.bankId ? ` · banco ${result.account.bankId}` : '' }}</p>
      <ul class="import-list">
        <li v-for="(t, i) in result.transactions.slice(0, 6)" :key="i">
          <span>{{ shortDate(t.date) }}</span><span class="desc__text">{{ t.description }}</span><span class="num">{{ formatSigned(t.amountCents) }}</span>
        </li>
        <li v-if="result.transactions.length > 6" class="muted">e mais {{ result.transactions.length - 6 }}…</li>
      </ul>
      <details v-if="result.errors.length" class="import-errors">
        <summary>{{ result.errors.length }} {{ result.errors.length === 1 ? 'linha ignorada' : 'linhas ignoradas' }}</summary>
        <ul><li v-for="e in result.errors" :key="e">{{ e }}</li></ul>
      </details>
      <p class="muted small">Lançamentos já importados antes são reconhecidos e não entram de novo. As categorias são sugeridas pelas regras.</p>
    </div>

    <footer class="dialog__foot">
      <button type="button" class="btn" @click="dialog.close()">Cancelar</button>
      <button type="button" class="btn btn--primary" :disabled="!result || !result.transactions.length" @click="confirm">
        Importar {{ result?.transactions.length || '' }}
      </button>
    </footer>
  </dialog>
</template>
