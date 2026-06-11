# Sair do "em construção"

Hoje, 5 das 10 páginas do sistema ainda são placeholders ("Em construção"). As páginas Dashboard, Clientes, Fornecedores, Categorias e Lista de Faltas já estão funcionando. Este plano constrói as 5 restantes, na ordem em que destravam a operação da loja.

## 1. Produtos (CRUD + estoque + fotos)

Tela única com busca, filtros (categoria, fornecedor, "abaixo do mínimo") e tabela responsiva (vira lista de cards no celular).

- Cadastro/edição em modal: nome, descrição, código de barras, categoria, fornecedor, preço de custo, preço de venda, margem (calculada), estoque atual, estoque mínimo, unidade, ativo/inativo, foto.
- Upload da foto vai para o bucket `produtos` (privado) → exibida via URL assinada.
- Vendedor vê a lista mas **não vê custo nem margem** e não pode editar/excluir (só admin).
- Indicador visual quando `estoque_atual ≤ estoque_mínimo`.
- Excluir pede confirmação; ajuste manual de estoque grava em `movimentacoes_estoque` (motivo obrigatório).

## 2. PDV — Frente de caixa

O coração da loja. Layout em duas colunas no desktop, abas no celular.

- Busca por nome ou código de barras (foco automático no input, atalho `F2`).
- Carrinho com quantidade editável, subtotal por item, remover item.
- Desconto no total em R$ ou %.
- Cliente opcional (busca rápida).
- Formas de pagamento múltiplas na mesma venda (dinheiro, débito, crédito, PIX, fiado). Cálculo automático de troco quando há dinheiro.
- **Bloqueia a venda se não houver caixa aberto** — mostra botão "Abrir caixa".
- Ao finalizar: grava `venda` + itens + pagamentos, dispara o trigger que baixa o estoque, mostra recibo imprimível (HTML/print) e limpa o carrinho.
- Atalhos: `F2` busca, `F4` finaliza, `Esc` cancela item.

## 3. Caixa

Página com 3 estados: sem caixa aberto, caixa aberto, histórico.

- **Abrir caixa**: valor inicial + turno (manhã/tarde/noite).
- **Caixa aberto**: resumo em tempo real (vendas por forma de pagamento, sangrias, suprimentos, saldo esperado). Botões "Sangria" e "Suprimento" pedem valor + motivo.
- **Fechar caixa**: mostra esperado por forma de pagamento, pede valor contado, calcula diferença e grava o fechamento.
- **Histórico**: lista de caixas anteriores com data, operador, abertura, fechamento e diferença.

## 4. Usuários (somente admin)

- Lista com nome, e-mail, papel (admin/vendedor), status.
- "Convidar usuário": cria via server function com `auth.admin.createUser`, define o perfil e grava o papel em `user_roles`.
- Alterar papel, ativar/desativar, resetar senha (envia link).
- Não permite remover o próprio usuário nem rebaixar o último admin.

## 5. Configurações (somente admin)

Página com abas:

- **Loja**: nome, CNPJ, endereço, telefone, logo (já temos), texto do rodapé do recibo.
- **Operação**: percentual padrão de desconto máximo, exigir cliente em fiado (sim/não), alerta de estoque baixo.
- **Conta**: trocar a própria senha (com aviso destacado se ainda for `123456`).

## Ajustes técnicos transversais

- Server functions para operações sensíveis: finalizar venda (transação), abrir/fechar caixa, sangria/suprimento, ajuste de estoque, gestão de usuários.
- TanStack Query em todas as listagens, com `invalidateQueries` após mutações.
- Componentes reutilizáveis: `MoneyInput` (R$ com máscara), `ConfirmDialog`, `EmptyState`, `LoadingSkeleton`.
- Toasts (sonner) e validação com mensagens em pt-BR em todos os formulários.
- Tudo responsivo (mobile-first no PDV, que é o uso mais comum no balcão).

## Entrega

Vou entregar em duas rodadas para você poder testar cedo:

1. **Rodada A**: Produtos + PDV + Caixa (o tripé que faz a loja vender).
2. **Rodada B**: Usuários + Configurações (administração).

Pronto para começar pela Rodada A?
