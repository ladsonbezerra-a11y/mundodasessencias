
-- =========================
-- ENUMS
-- =========================
CREATE TYPE public.app_role AS ENUM ('admin','vendedor');
CREATE TYPE public.venda_status AS ENUM ('concluida','cancelada');
CREATE TYPE public.caixa_status AS ENUM ('aberto','fechado');
CREATE TYPE public.caixa_turno AS ENUM ('manha','tarde');
CREATE TYPE public.forma_pagamento AS ENUM ('dinheiro','pix','credito','debito');
CREATE TYPE public.movimentacao_tipo AS ENUM ('entrada','saida','ajuste');
CREATE TYPE public.caixa_mov_tipo AS ENUM ('sangria','suprimento');

-- =========================
-- PROFILES
-- =========================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL DEFAULT '',
  email TEXT,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- =========================
-- USER ROLES
-- =========================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin')
$$;

-- profiles policies
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "profiles_admin_all" ON public.profiles FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- user_roles policies
CREATE POLICY "user_roles_select_self_or_admin" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "user_roles_admin_write" ON public.user_roles FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Trigger: criar profile no signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email,'@',1)), NEW.email);
  -- default role = vendedor
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'vendedor')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =========================
-- CATEGORIAS
-- =========================
CREATE TABLE public.categorias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categorias TO authenticated;
GRANT ALL ON public.categorias TO service_role;
ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;
CREATE POLICY "categorias_read_all" ON public.categorias FOR SELECT TO authenticated USING (true);
CREATE POLICY "categorias_admin_write" ON public.categorias FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- =========================
-- FORNECEDORES
-- =========================
CREATE TABLE public.fornecedores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  cnpj TEXT,
  contato TEXT,
  telefone TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fornecedores TO authenticated;
GRANT ALL ON public.fornecedores TO service_role;
ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fornecedores_read_all" ON public.fornecedores FOR SELECT TO authenticated USING (true);
CREATE POLICY "fornecedores_admin_write" ON public.fornecedores FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- =========================
-- PRODUTOS
-- =========================
CREATE TABLE public.produtos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  descricao TEXT,
  referencia TEXT,
  marca TEXT,
  unidade TEXT NOT NULL DEFAULT 'un',
  foto_url TEXT,
  categoria_id UUID REFERENCES public.categorias(id) ON DELETE SET NULL,
  fornecedor_id UUID REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  codigo_barras TEXT,
  preco_custo NUMERIC(12,2) NOT NULL DEFAULT 0,
  preco_venda NUMERIC(12,2) NOT NULL DEFAULT 0,
  estoque_atual NUMERIC(12,3) NOT NULL DEFAULT 0,
  estoque_minimo NUMERIC(12,3) NOT NULL DEFAULT 0,
  pedido_feito BOOLEAN NOT NULL DEFAULT FALSE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_produtos_nome ON public.produtos USING gin (to_tsvector('portuguese', nome));
CREATE INDEX idx_produtos_codigo_barras ON public.produtos (codigo_barras);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.produtos TO authenticated;
GRANT ALL ON public.produtos TO service_role;
ALTER TABLE public.produtos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "produtos_read_all" ON public.produtos FOR SELECT TO authenticated USING (true);
CREATE POLICY "produtos_admin_write" ON public.produtos FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- =========================
-- MOVIMENTAÇÕES DE ESTOQUE
-- =========================
CREATE TABLE public.movimentacoes_estoque (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id UUID NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  tipo public.movimentacao_tipo NOT NULL,
  quantidade NUMERIC(12,3) NOT NULL,
  motivo TEXT,
  usuario_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  venda_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.movimentacoes_estoque TO authenticated;
GRANT ALL ON public.movimentacoes_estoque TO service_role;
ALTER TABLE public.movimentacoes_estoque ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mov_read_all" ON public.movimentacoes_estoque FOR SELECT TO authenticated USING (true);
CREATE POLICY "mov_insert_auth" ON public.movimentacoes_estoque FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

-- =========================
-- CLIENTES
-- =========================
CREATE TABLE public.clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  telefone TEXT,
  email TEXT,
  cpf_cnpj TEXT,
  endereco TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clientes TO authenticated;
GRANT ALL ON public.clientes TO service_role;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clientes_read_all" ON public.clientes FOR SELECT TO authenticated USING (true);
CREATE POLICY "clientes_insert_auth" ON public.clientes FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "clientes_update_auth" ON public.clientes FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL);
CREATE POLICY "clientes_admin_delete" ON public.clientes FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

-- =========================
-- CAIXAS
-- =========================
CREATE TABLE public.caixas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  turno public.caixa_turno NOT NULL,
  operador_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  valor_abertura NUMERIC(12,2) NOT NULL DEFAULT 0,
  data_abertura TIMESTAMPTZ NOT NULL DEFAULT now(),
  data_fechamento TIMESTAMPTZ,
  total_dinheiro NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_pix NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_credito NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_debito NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_sangria NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_suprimento NUMERIC(12,2) NOT NULL DEFAULT 0,
  valor_esperado NUMERIC(12,2) NOT NULL DEFAULT 0,
  valor_informado NUMERIC(12,2),
  diferenca NUMERIC(12,2),
  status public.caixa_status NOT NULL DEFAULT 'aberto',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_caixas_operador ON public.caixas (operador_id);
CREATE INDEX idx_caixas_status ON public.caixas (status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.caixas TO authenticated;
GRANT ALL ON public.caixas TO service_role;
ALTER TABLE public.caixas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "caixas_select_own_or_admin" ON public.caixas FOR SELECT TO authenticated
  USING (operador_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "caixas_insert_own" ON public.caixas FOR INSERT TO authenticated
  WITH CHECK (operador_id = auth.uid());
CREATE POLICY "caixas_update_own_or_admin" ON public.caixas FOR UPDATE TO authenticated
  USING (operador_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "caixas_admin_delete" ON public.caixas FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- =========================
-- CAIXA MOVIMENTAÇÕES (sangria/suprimento)
-- =========================
CREATE TABLE public.caixa_movimentacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  caixa_id UUID NOT NULL REFERENCES public.caixas(id) ON DELETE CASCADE,
  tipo public.caixa_mov_tipo NOT NULL,
  valor NUMERIC(12,2) NOT NULL CHECK (valor > 0),
  motivo TEXT,
  usuario_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.caixa_movimentacoes TO authenticated;
GRANT ALL ON public.caixa_movimentacoes TO service_role;
ALTER TABLE public.caixa_movimentacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cmov_select_own_or_admin" ON public.caixa_movimentacoes FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid()) OR EXISTS (
      SELECT 1 FROM public.caixas c WHERE c.id = caixa_id AND c.operador_id = auth.uid()
    )
  );
CREATE POLICY "cmov_insert_own" ON public.caixa_movimentacoes FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.caixas c WHERE c.id = caixa_id AND c.operador_id = auth.uid() AND c.status = 'aberto')
  );

-- =========================
-- VENDAS
-- =========================
CREATE SEQUENCE public.vendas_numero_seq START 1;
CREATE TABLE public.vendas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero INT NOT NULL DEFAULT nextval('public.vendas_numero_seq'),
  cliente_id UUID REFERENCES public.clientes(id) ON DELETE SET NULL,
  vendedor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  caixa_id UUID REFERENCES public.caixas(id) ON DELETE SET NULL,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  desconto NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  status public.venda_status NOT NULL DEFAULT 'concluida',
  observacao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_vendas_vendedor ON public.vendas (vendedor_id);
CREATE INDEX idx_vendas_caixa ON public.vendas (caixa_id);
CREATE INDEX idx_vendas_created ON public.vendas (created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendas TO authenticated;
GRANT ALL ON public.vendas TO service_role;
ALTER TABLE public.vendas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vendas_select_own_or_admin" ON public.vendas FOR SELECT TO authenticated
  USING (vendedor_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "vendas_insert_own" ON public.vendas FOR INSERT TO authenticated
  WITH CHECK (vendedor_id = auth.uid());
CREATE POLICY "vendas_update_admin" ON public.vendas FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "vendas_delete_admin" ON public.vendas FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- =========================
-- VENDA ITENS
-- =========================
CREATE TABLE public.venda_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venda_id UUID NOT NULL REFERENCES public.vendas(id) ON DELETE CASCADE,
  produto_id UUID NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  quantidade NUMERIC(12,3) NOT NULL CHECK (quantidade > 0),
  preco_unitario NUMERIC(12,2) NOT NULL,
  subtotal NUMERIC(12,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.venda_itens TO authenticated;
GRANT ALL ON public.venda_itens TO service_role;
ALTER TABLE public.venda_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vi_select_via_venda" ON public.venda_itens FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid()) OR EXISTS (
      SELECT 1 FROM public.vendas v WHERE v.id = venda_id AND v.vendedor_id = auth.uid()
    )
  );
CREATE POLICY "vi_insert_own_venda" ON public.venda_itens FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.vendas v WHERE v.id = venda_id AND v.vendedor_id = auth.uid())
  );

-- =========================
-- VENDA PAGAMENTOS
-- =========================
CREATE TABLE public.venda_pagamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venda_id UUID NOT NULL REFERENCES public.vendas(id) ON DELETE CASCADE,
  forma public.forma_pagamento NOT NULL,
  valor NUMERIC(12,2) NOT NULL CHECK (valor > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.venda_pagamentos TO authenticated;
GRANT ALL ON public.venda_pagamentos TO service_role;
ALTER TABLE public.venda_pagamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vp_select_via_venda" ON public.venda_pagamentos FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid()) OR EXISTS (
      SELECT 1 FROM public.vendas v WHERE v.id = venda_id AND v.vendedor_id = auth.uid()
    )
  );
CREATE POLICY "vp_insert_own_venda" ON public.venda_pagamentos FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.vendas v WHERE v.id = venda_id AND v.vendedor_id = auth.uid())
  );

-- =========================
-- TRIGGER: baixa de estoque ao inserir item; estorno ao cancelar venda
-- =========================
CREATE OR REPLACE FUNCTION public.venda_item_after_insert()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status public.venda_status;
DECLARE v_user UUID;
BEGIN
  SELECT status, vendedor_id INTO v_status, v_user FROM public.vendas WHERE id = NEW.venda_id;
  IF v_status = 'concluida' THEN
    UPDATE public.produtos SET estoque_atual = estoque_atual - NEW.quantidade WHERE id = NEW.produto_id;
    INSERT INTO public.movimentacoes_estoque (produto_id, tipo, quantidade, motivo, usuario_id, venda_id)
      VALUES (NEW.produto_id, 'saida', NEW.quantidade, 'Venda #'||(SELECT numero FROM public.vendas WHERE id=NEW.venda_id), v_user, NEW.venda_id);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_venda_item_baixa
AFTER INSERT ON public.venda_itens
FOR EACH ROW EXECUTE FUNCTION public.venda_item_after_insert();

CREATE OR REPLACE FUNCTION public.venda_after_update_status()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r RECORD;
BEGIN
  IF OLD.status = 'concluida' AND NEW.status = 'cancelada' THEN
    FOR r IN SELECT produto_id, quantidade FROM public.venda_itens WHERE venda_id = NEW.id LOOP
      UPDATE public.produtos SET estoque_atual = estoque_atual + r.quantidade WHERE id = r.produto_id;
      INSERT INTO public.movimentacoes_estoque (produto_id, tipo, quantidade, motivo, usuario_id, venda_id)
        VALUES (r.produto_id, 'entrada', r.quantidade, 'Estorno venda #'||NEW.numero, auth.uid(), NEW.id);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_venda_estorno
AFTER UPDATE ON public.vendas
FOR EACH ROW EXECUTE FUNCTION public.venda_after_update_status();

-- =========================
-- CONFIGURAÇÕES DA LOJA
-- =========================
CREATE TABLE public.configuracoes (
  id INT PRIMARY KEY DEFAULT 1,
  nome_loja TEXT NOT NULL DEFAULT 'Mundo das Essências',
  cnpj TEXT,
  endereco TEXT,
  telefone TEXT,
  logo_url TEXT,
  estoque_minimo_padrao NUMERIC(12,3) NOT NULL DEFAULT 5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (id = 1)
);
GRANT SELECT ON public.configuracoes TO authenticated;
GRANT ALL ON public.configuracoes TO service_role;
ALTER TABLE public.configuracoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "config_read_all" ON public.configuracoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "config_admin_write" ON public.configuracoes FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
INSERT INTO public.configuracoes (id) VALUES (1) ON CONFLICT DO NOTHING;
