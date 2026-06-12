
-- Revoke EXECUTE on trigger-only SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.venda_item_after_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.venda_after_update_status() FROM PUBLIC, anon, authenticated;

-- clientes: restrict UPDATE to admins
DROP POLICY IF EXISTS clientes_update_auth ON public.clientes;
CREATE POLICY clientes_update_admin ON public.clientes
  FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- configuracoes: SELECT admins only
DROP POLICY IF EXISTS config_read_all ON public.configuracoes;
CREATE POLICY config_read_admin ON public.configuracoes
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- fornecedores: SELECT admins only
DROP POLICY IF EXISTS fornecedores_read_all ON public.fornecedores;
CREATE POLICY fornecedores_read_admin ON public.fornecedores
  FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- storage produtos: restrict insert/update to admins
DROP POLICY IF EXISTS produtos_storage_insert ON storage.objects;
DROP POLICY IF EXISTS produtos_storage_update ON storage.objects;
CREATE POLICY produtos_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'produtos' AND public.is_admin(auth.uid()));
CREATE POLICY produtos_storage_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'produtos' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'produtos' AND public.is_admin(auth.uid()));
