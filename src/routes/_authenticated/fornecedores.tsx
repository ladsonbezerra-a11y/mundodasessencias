import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/fornecedores")({
  component: FornecedoresPage,
});

function FornecedoresPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    nome: "",
    cnpj: "",
    contato: "",
    telefone: "",
    email: "",
  });

  const { data } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: async () => {
      const { data } = await supabase.from("fornecedores").select("*").order("nome");
      return data ?? [];
    },
  });

  async function add() {
    if (!form.nome.trim()) return toast.error("Nome é obrigatório");
    const { error } = await supabase.from("fornecedores").insert(form);
    if (error) return toast.error(error.message);
    setForm({ nome: "", cnpj: "", contato: "", telefone: "", email: "" });
    qc.invalidateQueries({ queryKey: ["fornecedores"] });
    toast.success("Fornecedor adicionado");
  }

  async function del(id: string) {
    if (!confirm("Excluir fornecedor?")) return;
    const { error } = await supabase.from("fornecedores").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["fornecedores"] });
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Fornecedores</h1>
      <Card className="p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-5">
          <Field label="Nome*" value={form.nome} onChange={(v) => setForm({ ...form, nome: v })} />
          <Field label="CNPJ" value={form.cnpj} onChange={(v) => setForm({ ...form, cnpj: v })} />
          <Field label="Contato" value={form.contato} onChange={(v) => setForm({ ...form, contato: v })} />
          <Field label="Telefone" value={form.telefone} onChange={(v) => setForm({ ...form, telefone: v })} />
          <Field label="E-mail" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
        </div>
        <Button onClick={add}>Adicionar fornecedor</Button>
      </Card>

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left">
            <tr>
              <th className="p-2">Nome</th>
              <th className="p-2">CNPJ</th>
              <th className="p-2">Telefone</th>
              <th className="p-2">E-mail</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {data?.map((f) => (
              <tr key={f.id} className="border-t">
                <td className="p-2">{f.nome}</td>
                <td className="p-2">{f.cnpj}</td>
                <td className="p-2">{f.telefone}</td>
                <td className="p-2">{f.email}</td>
                <td className="p-2">
                  <Button variant="ghost" size="icon" onClick={() => del(f.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))}
            {!data?.length && (
              <tr>
                <td colSpan={5} className="p-4 text-center text-muted-foreground">
                  Nenhum fornecedor.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
