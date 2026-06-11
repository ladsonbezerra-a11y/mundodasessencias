import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import {
  adminCreateUser,
  adminSetUserActive,
  adminSetUserRole,
  adminDeleteUser,
} from "@/lib/admin-users.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Trash2, UserPlus } from "lucide-react";
import { useAuth, useRole } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/usuarios")({
  component: UsuariosPage,
});

function UsuariosPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: myRole } = useRole();
  const isAdmin = myRole === "admin";
  const createFn = useServerFn(adminCreateUser);
  const activeFn = useServerFn(adminSetUserActive);
  const roleFn = useServerFn(adminSetUserRole);
  const deleteFn = useServerFn(adminDeleteUser);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    email: "",
    password: "",
    nome: "",
    role: "vendedor" as "admin" | "vendedor",
  });
  const [saving, setSaving] = useState(false);

  const { data: usuarios } = useQuery({
    queryKey: ["usuarios"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id,nome,email,ativo,created_at")
        .order("created_at", { ascending: false });
      const { data: roles } = await supabase.from("user_roles").select("user_id,role");
      const roleMap = new Map<string, string>();
      (roles ?? []).forEach((r: any) => roleMap.set(r.user_id, r.role));
      return (profiles ?? []).map((p: any) => ({ ...p, role: roleMap.get(p.id) ?? "vendedor" }));
    },
  });

  if (!isAdmin) {
    return (
      <Card className="p-6">
        <p className="text-muted-foreground">Acesso restrito a administradores.</p>
      </Card>
    );
  }

  async function criar() {
    if (!form.email || !form.password || !form.nome) {
      return toast.error("Preencha todos os campos");
    }
    setSaving(true);
    try {
      await createFn({ data: form });
      toast.success("Usuário criado");
      setOpen(false);
      setForm({ email: "", password: "", nome: "", role: "vendedor" });
      qc.invalidateQueries({ queryKey: ["usuarios"] });
    } catch (e: any) {
      toast.error(e.message ?? "Erro");
    } finally {
      setSaving(false);
    }
  }

  async function toggleAtivo(u: any) {
    try {
      await activeFn({ data: { userId: u.id, ativo: !u.ativo } });
      qc.invalidateQueries({ queryKey: ["usuarios"] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  async function trocarPapel(u: any, role: "admin" | "vendedor") {
    try {
      await roleFn({ data: { userId: u.id, role } });
      qc.invalidateQueries({ queryKey: ["usuarios"] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  async function excluir(u: any) {
    if (u.id === user?.id) return toast.error("Você não pode excluir a si mesmo");
    if (!confirm(`Excluir usuário ${u.nome}?`)) return;
    try {
      await deleteFn({ data: { userId: u.id } });
      qc.invalidateQueries({ queryKey: ["usuarios"] });
      toast.success("Usuário excluído");
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Usuários</h1>
        <Button onClick={() => setOpen(true)}>
          <UserPlus className="h-4 w-4 mr-1" /> Novo usuário
        </Button>
      </div>

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-3">Nome</th>
              <th className="p-3">E-mail</th>
              <th className="p-3">Papel</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {(usuarios ?? []).map((u: any) => (
              <tr key={u.id} className="border-t">
                <td className="p-3 font-medium">{u.nome}</td>
                <td className="p-3 text-muted-foreground">{u.email}</td>
                <td className="p-3">
                  <select
                    value={u.role}
                    disabled={u.id === user?.id}
                    onChange={(e) => trocarPapel(u, e.target.value as any)}
                    className="h-8 rounded border bg-background px-2 text-sm"
                  >
                    <option value="vendedor">Vendedor</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td className="p-3">
                  <Badge variant={u.ativo ? "default" : "secondary"}>
                    {u.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                </td>
                <td className="p-3 text-right space-x-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={u.id === user?.id}
                    onClick={() => toggleAtivo(u)}
                  >
                    {u.ativo ? "Desativar" : "Ativar"}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={u.id === user?.id}
                    onClick={() => excluir(u)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo usuário</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome</Label>
              <Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            </div>
            <div>
              <Label>E-mail</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label>Senha inicial</Label>
              <Input
                type="text"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div>
              <Label>Papel</Label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as any })}
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              >
                <option value="vendedor">Vendedor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={criar} disabled={saving}>
              {saving ? "Criando..." : "Criar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
