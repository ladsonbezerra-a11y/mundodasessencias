# Orçamento no PDV + busca de cliente digitável

Duas mudanças focadas, só no PDV. Sem alterações no banco.

## 1. Botão "Gerar orçamento" no carrinho

No carrinho do PDV, ao lado de "Finalizar venda", adicionar um botão secundário **"Gerar orçamento"**.

Comportamento:
- Não exige caixa aberto (orçamento não é venda).
- Não exige forma de pagamento.
- Não grava nada no banco (não baixa estoque, não cria venda).
- Exige pelo menos 1 item no carrinho.
- Abre um modal de impressão parecido com o recibo atual, mas como **ORÇAMENTO**:
  - Cabeçalho com a **logo da loja** (mesma `src/assets/logo.jpeg.asset.json` já usada na tela inicial e no shell).
  - Título grande: "ORÇAMENTO".
  - Data de emissão e **validade de 7 dias** (texto fixo: "Válido até DD/MM/AAAA").
  - Nome do cliente (se selecionado) ou "Cliente não informado".
  - Lista de itens (qtd × nome × unitário × subtotal).
  - Subtotal, desconto (se houver) e total.
  - Rodapé: "Este documento não é um comprovante fiscal."
  - Botões: **Imprimir** e **Fechar**.
- Após fechar o modal, o carrinho permanece intacto (permite converter em venda depois clicando em Finalizar).

## 2. Busca de cliente digitável (apenas no PDV)

Hoje o campo "Cliente" é um `<select>` com todos os clientes. Trocar por um combobox com busca:

- Input de texto com placeholder "Buscar cliente por nome ou CPF…".
- Ao digitar (com debounce de ~200 ms), consulta `clientes` filtrando por `nome ilike %q%` OR `cpf ilike %q%`, limite 8.
- Dropdown mostra os resultados; clicar seleciona e fecha.
- Botão "x" para limpar a seleção.
- Quando vazio (nenhum texto), não mostra lista — evita carregar todos os clientes.
- Mantém o estado `clienteId` atual; nenhum outro código do PDV muda.

## Detalhes técnicos

- Arquivo único alterado: `src/routes/_authenticated/pdv.tsx`.
- Reutilizar o componente `ReciboModal` ou criar um `OrcamentoModal` separado (mais limpo) que aceite `{ itens, subtotal, desconto, total, cliente, validade }`.
- Importar a logo: `import logo from "@/assets/logo.jpeg.asset.json"` e usar `<img src={logo.url} />` no cabeçalho do orçamento (mesmo padrão de `AppShell.tsx`).
- Estilos de impressão: reaproveitar as classes `print:` já existentes no `ReciboModal`.
- Busca de cliente: criar um pequeno componente local `ClienteCombobox` dentro do mesmo arquivo, usando `useQuery` com `queryKey: ["clientes-busca", termo]` e `enabled: termo.length >= 2`. Remover o `useQuery` atual `["clientes-min"]` e o `<select>`.
- Sem migrations, sem novas tabelas, sem novas dependências.

## Fora de escopo

- Não salvar orçamentos no banco (você escolheu apenas o botão de gerar/imprimir).
- Não mexer em outros lugares onde aparece seleção de cliente.
- Não criar página/aba separada de orçamentos.
