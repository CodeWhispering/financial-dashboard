![Caixa — painel de finanças pessoais](.github/banner.png)

# Caixa — painel de finanças pessoais

[![Testes](https://github.com/CodeWhispering/financial-dashboard/actions/workflows/testes.yml/badge.svg)](https://github.com/CodeWhispering/financial-dashboard/actions/workflows/testes.yml)

Painel de finanças em **Vue 3** que começa pelo arquivo que o seu banco já entrega: importe o extrato **OFX** (o "salvar extrato" do internet banking) ou **CSV**, e o painel categoriza os lançamentos por regras, acompanha o **orçamento por categoria** e mostra a evolução em gráficos próprios. **Os dados ficam no seu navegador.**

![Painel de novembro com o extrato importado](screenshots/desktop.png)

## O problema

Planilha de gastos morre na segunda semana porque digitar cada compra cansa. O extrato já tem tudo, mas cada banco exporta de um jeito: OFX em SGML antigo com acentos em Windows-1252, OFX 2 em XML, CSV com ponto e vírgula, vírgula decimal, débito e crédito em colunas separadas, linha de "saldo" no meio. Este painel lê esses formatos, reconhece o que já foi importado e sugere a categoria de cada lançamento.

## Funcionalidades

### Importação de extrato
- **Leitor de OFX próprio** (sem biblioteca): OFX 1.x em SGML (tags sem fechamento, o formato da maioria dos bancos brasileiros) e OFX 2.x em XML, conta corrente e cartão
- Respeita a codificação do cabeçalho (`CHARSET:1252`), então "PADARIA SÃO JOÃO" não vira "PADARIA S�O JO�O"; entende entidades (`&amp;`), datas com fuso (`20261103120000[-3:BRT]`) e valor com vírgula ou ponto
- **CSV** com detecção de separador e das colunas pelo cabeçalho (Data/Histórico/Valor, Crédito/Débito…), valores em formato brasileiro (`1.234,56`, `(50,00)`, `150,00-`), linhas de saldo ignoradas e CSV do Excel em Windows-1252
- **Prévia antes de gravar**: quantidade, período, entradas, saídas, primeiras linhas e as linhas ignoradas com o motivo
- **Sem duplicar**: o mesmo extrato importado de novo é reconhecido (pelo `FITID` do OFX ou por data + valor + descrição), sem descartar duas compras iguais legítimas no mesmo dia

### Categorias
- Regras prontas com palavras comuns em extratos brasileiros (aluguel, energia, supermercado, farmácia, streaming, tarifa, salário…)
- **Regras suas** ("se a descrição contém *padaria são joão* → Mercado") vêm antes das prontas e são **reaplicadas** aos lançamentos importados
- Uma regra de despesa não classifica uma receita (o estorno do mercado não vira "Mercado")
- Categoria corrigida à mão fica travada: as regras não a sobrescrevem depois

### Painel
- Receitas, despesas e saldo do mês, com variação contra o mês anterior
- **Saldo acumulado no mês** (linha, com mira e dica por dia)
- **Últimos 6 meses**: receitas × despesas em barras agrupadas; clicar num mês abre o mês
- **Despesas por categoria × orçamento**: barra do gasto, traço do limite e aviso **com ícone e texto** quando passa ou chega perto (nunca só a cor)
- Lançamentos com busca (inclusive pela categoria), filtros por tipo e categoria, ordenação, paginação, edição e exclusão com **desfazer**
- Lançamento manual com validação, exportação do mês em **CSV para o Excel** (ponto e vírgula, vírgula decimal, BOM e proteção contra fórmulas)
- **Dados de exemplo** (seis meses de um orçamento inventado) marcados como "exemplo" na tela, com um botão para removê-los de uma vez

### Gráficos
SVG desenhado no projeto, seguindo regras de visualização de dados: uma escala só por gráfico, valores "redondos" no eixo, barras finas com base reta, as duas séries em azul e laranja de uma paleta **validada para daltonismo**, legenda e dica ao passar o mouse. Cada gráfico tem **"Ver tabela"** com os mesmos números, para leitor de tela e para quem prefere números.

## Tecnologias

- **Vue 3** (Composition API, `<script setup>`) com **Vite**
- **JavaScript (ES Modules)**; toda a lógica em módulos puros em `src/lib/`, sem dependências além do Vue
- **Vitest** + **jsdom** (os componentes são montados com o próprio `createApp`)
- Fonte **Manrope** empacotada pelo `@fontsource` (OFL)

## Estrutura

```
financial-dashboard/
├── src/
│   ├── App.vue
│   ├── store.js              # Estado reativo, ações e persistência
│   ├── components/           # KpiCards, BalanceChart, MonthsChart, BudgetPanel,
│   │                         # TransactionsTable e os diálogos
│   └── lib/
│       ├── ofx.js            # Leitor de OFX 1.x/2.x
│       ├── csv.js            # Importação e exportação CSV
│       ├── money.js          # Centavos, formatos brasileiros
│       ├── categories.js     # Categorias e regras
│       ├── model.js          # Validação, importação sem duplicar, filtros
│       ├── stats.js          # Números e escalas dos gráficos
│       ├── storage.js        # localStorage validado
│       └── demo.js           # Dados de exemplo
└── tests/
```

## Instalação e execução

> **No Windows:** dois cliques em `iniciar.bat` instalam as dependências (só na primeira vez) e abrem o projeto.

Requisitos: **Node.js 20+** e npm.

```bash
git clone https://github.com/CodeWhispering/financial-dashboard.git
cd financial-dashboard
npm install
npm run dev       # http://localhost:5173
npm run build     # gera dist/ (caminhos relativos)
```

Sem servidor e sem variáveis de ambiente. Para testar a importação, use o extrato OFX do seu banco (geralmente em "Extrato → Exportar/Salvar → OFX/Money").

## Testes

```bash
npm test
```

- **Dinheiro e datas**: 15 formatos de valor, formatos de data, meses e anos bissextos
- **OFX**: SGML em Windows-1252 com acentos e entidades, XML de cartão, data inválida, saldo, decodificação pelo cabeçalho
- **CSV**: separador, aspas e quebras de linha, colunas pelo cabeçalho, valor único ou crédito/débito, linhas inválidas com número, exportação com proteção contra fórmulas
- **Categorias e lançamentos**: regras prontas e do usuário, receita × despesa, duplicados por FITID e por impressão digital, reaplicar regras respeitando correções manuais, filtros e ordenação
- **Painel**: resumo do mês, despesas × orçamento, saldo acumulado, série mensal e escalas
- **Interface (jsdom)**: dados de exemplo, importação de OFX com prévia e sem duplicar, CSV inválido, lançamento com validação, desfazer exclusão, aviso de orçamento e tabelas dos gráficos

O teste de interface no Chrome (desktop e mobile) importa um OFX em Windows-1252, cria uma regra, define orçamentos, importa o mesmo arquivo de novo para conferir que nada duplica e mostra os seis meses com os dados de exemplo.

## Capturas de tela

| Importação com prévia | Regras de categoria |
|---|---|
| ![Importação](screenshots/import.png) | ![Regras](screenshots/rules.png) |

| Seis meses (dados de exemplo) | Mobile |
|---|---|
| ![Seis meses](screenshots/demo.png) | ![Mobile](screenshots/mobile.png) |

## Projetos relacionados

Quatro projetos de finanças, cada um para um público:

- **#17 Dashboard financeiro (este):** pessoa física, pelo extrato: importa OFX/CSV do banco e categoriza por regras.
- [#37 API financeira](https://github.com/CodeWhispering/finance-api): empresa, pelo caixa: contas a pagar e a receber, juros, fluxo projetado e conciliação.
- [#65 Controle de despesas empresariais](https://github.com/CodeWhispering/expense-tracker): empresa, pelas despesas da equipe: comprovantes, política, aprovação e reembolso.
- [#93 Finanças pessoais com cartão, metas e patrimônio](https://github.com/CodeWhispering/finance-app-charts): pessoa física, pelo planejamento: cartão com fatura, orçamento, metas e patrimônio.

## Licença

MIT. A fonte Manrope é distribuída sob a SIL Open Font License 1.1.
