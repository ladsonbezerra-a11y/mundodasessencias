## Sistema de Gestão — Loja de Varejo (MVP em fases)

Visual: paleta azul/branco (já aplicada). Backend: Lovable Cloud (Postgres + Auth + Storage + RLS). Idioma: pt-BR. Moeda R$. Fuso America/Recife.

---

### Fase 1 — Fundação + Operação básica (este ciclo)

Objetivo: loja já consegue vender, controlar estoque e fechar caixa.

**1. Backend / Banco**
- Ativar Lovable Cloud.
- Migrations criando: `profiles`, `user_roles` (+ enum `app_role`: admin/vendedor + função `has_role`), `categorias`, `fornecedores`, `produtos`, `movimentacoes_estoque`, `clientes`, `vendas`, `venda_itens`, `venda_pagamentos`, `caixas` (turno manhã/tarde), `caixa_movimentacoes`.
- RLS em todas: vendedor enxerga só suas vendas/caixas; admin vê tudo. Custo/margem só para admin (coluna filtrada via view ou checagem no client + policy).
- Bucket Storage `produtos` (público) para fotos.
- Trigger: ao inserir `venda_itens` (status concluida), debitar `produtos.estoque_atual` e gravar `movimentacoes_estoque`. Ao cancelar venda, estornar.
- Trigger `handle_new_user` cria `profiles`; primeiro usuário NÃO vira admin automaticamente — vamos provisionar o admin via seed (ver abaixo).
- Seed inicial: usuário admin `mundodasessencias0@gmail.com` / `123456` + role admin + algumas categorias e produtos exemplo.

**2. Auth**
- Tela `/auth` (login + signup email/senha; signup desabilitado por padrão, só admin cria usuários depois).
- Layout `_authenticated` gerenciado pela integração.
- Hook `useAuth` + `useRole`.

**3. Layout / Shell**
- Sidebar fixa (shadcn) com itens condicionais por role.
- Header com nome do usuário + botão logout.
- Toggle tema claro/escuro (já temos tokens azul/branco).
- Responsivo (sidebar vira drawer no mobile).

**4. Módulos da Fase 1**
- **Dashboard**: cards (vendas hoje, semana, mês, ticket médio, valor estoque, status caixa) + alerta estoque baixo + gráfico 30 dias (Recharts) + top 5 produtos. Lucro do mês só para admin.
- **Produtos / Estoque**: CRUD completo com upload de foto, busca, filtro categoria/fornecedor, indicador estoque baixo, edição/exclusão só admin. Vendedor não vê custo nem margem.
- **Lista de Faltas**: tela listando produtos com `estoque_atual ≤ estoque_minimo`, marcar como "pedido feito".
- **PDV**: busca por nome/código de barras, carrinho, desconto (R$ ou %), múltiplas formas de pagamento na mesma venda (dinheiro/pix/crédito/débito), cálculo de troco, vincular cliente opcional, baixa automática de estoque, recibo imprimível (window.print). Atalhos teclado básicos. Bloqueia venda sem caixa aberto.
- **Caixa**: abertura com valor inicial + turno (manhã/tarde), sangria/suprimento com motivo, fechamento com totais por forma de pagamento, valor esperado vs informado, diferença. Histórico filtrável.
- **Clientes**: CRUD + histórico de compras.
- **Fornecedores**: CRUD.
- **Categorias**: CRUD.
- **Usuários** (admin): listar/criar/ativar-desativar/excluir vendedores, definir role.
- **Configurações** (admin): dados da loja (nome, CNPJ, endereço, telefone), parâmetro global de estoque baixo padrão.

### Fase 2 (depois)

- Relatórios completos com filtros Dia/Semana/Mês/Ano/intervalo + curva ABC.
- Log de auditoria (tabela + página).
- Exportações PDF e Excel/CSV.
- Recibo/lista de compras via WhatsApp (wa.me).
- Importação rápida de entrada de mercadoria em lote.
- Leitura por scanner de código de barras (input físico).

### Fase 3 (polimento)

- Notificações em tempo real (Realtime) para estoque/caixa.
- Múltiplas lojas, comissões de vendedor, fidelidade de cliente.

---

### Detalhes técnicos

- Stack: TanStack Start + React + TS + Tailwind v4 + shadcn (já no projeto) + Recharts + lucide.
- Roles via tabela `user_roles` separada + `has_role()` SECURITY DEFINER (nunca no profiles).
- Server functions (`createServerFn`) para operações sensíveis (fechar caixa, cancelar venda, criar usuário via admin API).
- Datas formatadas com `Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife' })`. Moeda com `Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' })`.
- Senha `123456` do admin: aviso será exibido para troca no primeiro login (não bloqueante no MVP).

Confirma que posso começar pela Fase 1?
