import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { Trash2, History } from "lucide-react";
import { useRole } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/clientes")({
  component: ClientesPage,
});

function ClientesPage() {
  const qc = useQueryClient();
  const { data: role } = useRole();
  const isAdmin = role === "admin";
  const [form, setForm] = useState({
    nome: "",
    telefone: "",
    email: "",
    cpf_cnpj: "",
    endereco: "",
  });
  const [historicoCliente, setHistoricoCliente] = useState<{ id: string; nome: string } | null>(
    null,
  );

  const { data } = useQuery({
    queryKey: ["clientes"],
    queryFn: async () => {
      const { data } = await supabase.from("clientes").select("*").order("nome");
      return data ?? [];
    },
  });

  async function add() {
    if (!form.nome.trim()) return toast.error("Nome é obrigatório");
    const { error } = await supabase.from("clientes").insert(form);
    if (error) return toast.error(error.message);
    setForm({ nome: "", telefone: "", email: "", cpf_cnpj: "", endereco: "" });
    qc.invalidateQueries({ queryKey: ["clientes"] });
    toast.success("Cliente adicionado");
  }

  async function del(id: string) {
    if (!confirm("Excluir cliente?")) return;
    const { error } = await supabase.from("clientes").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["clientes"] });
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Clientes</h1>
      <Card className="p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-5">
          <Field label="Nome*" value={form.nome} onChange={(v) => setForm({ ...form, nome: v })} />
          <Field label="Telefone/WhatsApp" value={form.telefone} onChange={(v) => setForm({ ...form, telefone: v })} />
          <Field label="E-mail" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
          <Field label="CPF/CNPJ" value={form.cpf_cnpj} onChange={(v) => setForm({ ...form, cpf_cnpj: v })} />
          <Field label="Endereço" value={form.endereco} onChange={(v) => setForm({ ...form, endereco: v })} />
        </div>
        <Button onClick={add}>Adicionar cliente</Button>
      </Card>

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left">
            <tr>
              <th className="p-2">Nome</th>
              <th className="p-2">Telefone</th>
              <th className="p-2">E-mail</th>
              <th className="p-2">CPF/CNPJ</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {data?.map((c) => (
              <tr key={c.id} className="border-t">
                <td className="p-2">{c.nome}</td>
                <td className="p-2">{c.telefone}</td>
                <td className="p-2">{c.email}</td>
                <td className="p-2">{c.cpf_cnpj}</td>
                <td className="p-2 flex gap-1 justify-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setHistoricoCliente({ id: c.id, nome: c.nome })}
                  >
                    <History className="h-4 w-4" />
                  </Button>
                  {isAdmin && (
                    <Button variant="ghost" size="icon" onClick={() => del(c.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {!data?.length && (
              <tr>
                <td colSpan={5} className="p-4 text-center text-muted-foreground">
                  Nenhum cliente.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <Dialog
        open={!!historicoCliente}
        onOpenChange={(o) => !o && setHistoricoCliente(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Histórico — {historicoCliente?.nome}</DialogTitle>
          </DialogHeader>
          {historicoCliente && <HistoricoCliente clienteId={historicoCliente.id} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HistoricoCliente({ clienteId }: { clienteId: string }) {
  const { data } = useQuery({
    queryKey: ["hist-cliente", clienteId],
    queryFn: async () => {
      const { data } = await supabase
        .from("vendas")
        .select("numero,total,created_at,status")
        .eq("cliente_id", clienteId)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });
  if (!data?.length) return <p className="text-sm text-muted-foreground">Sem compras.</p>;
  return (
    <ul className="divide-y max-h-96 overflow-y-auto">
      {data.map((v) => (
        <li key={v.numero} className="py-2 flex justify-between text-sm">
          <div>
            <div>Venda #{v.numero}</div>
            <div className="text-xs text-muted-foreground">{formatDateTime(v.created_at)}</div>
          </div>
          <div className="text-right">
            <div className="font-medium">{formatCurrency(v.total)}</div>
            <div className="text-xs capitalize">{v.status}</div>
          </div>
        </li>
      ))}
    </ul>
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
