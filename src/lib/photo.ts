import { supabase } from "@/integrations/supabase/client";

export async function getProdutoFotoUrl(path: string | null | undefined) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const { data } = await supabase.storage
    .from("produtos")
    .createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

export async function uploadProdutoFoto(file: File): Promise<string> {
  const ext = file.name.split(".").pop() || "jpg";
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("produtos")
    .upload(path, file, { upsert: false });
  if (error) throw error;
  return path;
}
