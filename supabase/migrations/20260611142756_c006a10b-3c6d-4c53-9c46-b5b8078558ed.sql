
CREATE POLICY "produtos_storage_read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'produtos');
CREATE POLICY "produtos_storage_insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'produtos');
CREATE POLICY "produtos_storage_update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'produtos');
CREATE POLICY "produtos_storage_delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'produtos' AND public.is_admin(auth.uid()));
