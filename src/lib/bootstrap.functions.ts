import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Cria o primeiro usuário admin SE ainda não houver nenhum admin no sistema.
 * Endpoint público (sem auth) — seguro porque só funciona uma vez.
 */
export const bootstrapAdmin = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        email: z.string().email(),
        password: z.string().min(6),
        nome: z.string().min(1).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { count } = await supabaseAdmin
      .from("user_roles")
      .select("*", { count: "exact", head: true })
      .eq("role", "admin");

    if ((count ?? 0) > 0) {
      return { ok: false as const, message: "Admin já provisionado." };
    }

    // Verifica se já existe usuário com esse email
    const { data: list } = await supabaseAdmin.auth.admin.listUsers();
    const existing = list?.users.find((u) => u.email === data.email);
    let userId = existing?.id;

    if (!userId) {
      const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: { nome: data.nome ?? "Administrador" },
      });
      if (error || !created.user) {
        return { ok: false as const, message: error?.message ?? "Erro ao criar usuário" };
      }
      userId = created.user.id;
    }

    // Garante role admin
    await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });

    // Remove a role 'vendedor' adicionada pelo trigger handle_new_user
    await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", userId)
      .eq("role", "vendedor");

    await supabaseAdmin
      .from("profiles")
      .upsert({ id: userId, nome: data.nome ?? "Administrador", email: data.email });

    return { ok: true as const, message: "Administrador criado." };
  });
