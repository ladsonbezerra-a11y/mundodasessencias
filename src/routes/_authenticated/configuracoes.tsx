import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { useRole } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  component: ConfigPage,
});

function ConfigPage() {
  const qc = useQueryClient();
  const { data: role } = useRole();
  const isAdmin = role === "admin";

  const { data: cfg } = useQuery({
    queryKey: ["config"],
    queryFn: async () => {
      const { data } = await supabase.from("configuracoes").select("*").eq("id", 1).maybeSingle();
      return data;
    },
  });

  const [form, setForm] = useState<any>({});
  useEffect(() => {
    if (cfg) setForm(cfg);
  }, [cfg]);

  const [pwd, setPwd] = useState({ nova: "", repetir: "" });

  async function salvar() {
    const { error } = await supabase
      .from("configuracoes")
      .update({
        nome_loja: form.nome_loja,
        cnpj: form.cnpj,
        endereco: form.endereco,
        telefone: form.telefone,
        estoque_minimo_padrao: Number(form.estoque_minimo_padrao) || 0,
      })
      .eq("id", 1);
    if (error) return toast.error(error.message);
    toast.success("Configurações salvas");
    qc.invalidateQueries({ queryKey: ["config"] });
  }

  async function trocarSenha() {
    if (pwd.nova.length < 6) return toast.error("Senha deve ter ao menos 6 caracteres");
    if (pwd.nova !== pwd.repetir) return toast.error("Senhas não conferem");
    const { error } = await supabase.auth.updateUser({ password: pwd.nova });
    if (error) return toast.error(error.message);
    toast.success("Senha alterada");
    setPwd({ nova: "", repetir: "" });
  }

  if (!isAdmin) {
    return (
      <Card className="p-6 space-y-3 max-w-md">
        <h1 className="text-xl font-bold">Minha conta</h1>
        <SenhaForm pwd={pwd} setPwd={setPwd} onSave={trocarSenha} />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Configurações</h1>
      <Tabs defaultValue="loja">
        <TabsList>
          <TabsTrigger value="loja">Loja</TabsTrigger>
          <TabsTrigger value="operacao">Operação</TabsTrigger>
          <TabsTrigger value="conta">Conta</TabsTrigger>
        </TabsList>
        <TabsContent value="loja">
          <Card className="p-6 space-y-3 max-w-2xl">
            <div>
              <Label>Nome da loja</Label>
              <Input value={form.nome_loja ?? ""} onChange={(e) => setForm({ ...form, nome_loja: e.target.value })} />
            </div>
            <div>
              <Label>CNPJ</Label>
              <Input value={form.cnpj ?? ""} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} />
            </div>
            <div>
              <Label>Endereço</Label>
              <Input value={form.endereco ?? ""} onChange={(e) => setForm({ ...form, endereco: e.target.value })} />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input value={form.telefone ?? ""} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />
            </div>
            <Button onClick={salvar}>Salvar</Button>
          </Card>
        </TabsContent>
        <TabsContent value="operacao">
          <Card className="p-6 space-y-3 max-w-md">
            <div>
              <Label>Estoque mínimo padrão</Label>
              <Input
                type="number"
                value={form.estoque_minimo_padrao ?? 0}
                onChange={(e) => setForm({ ...form, estoque_minimo_padrao: e.target.value })}
              />
            </div>
            <Button onClick={salvar}>Salvar</Button>
          </Card>
        </TabsContent>
        <TabsContent value="conta">
          <Card className="p-6 space-y-3 max-w-md">
            <SenhaForm pwd={pwd} setPwd={setPwd} onSave={trocarSenha} />
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SenhaForm({
  pwd,
  setPwd,
  onSave,
}: {
  pwd: { nova: string; repetir: string };
  setPwd: (v: { nova: string; repetir: string }) => void;
  onSave: () => void;
}) {
  return (
    <>
      <h2 className="font-semibold">Trocar minha senha</h2>
      <p className="text-xs text-muted-foreground">
        Se ainda estiver usando a senha inicial <code>123456</code>, troque agora.
      </p>
      <div>
        <Label>Nova senha</Label>
        <Input
          type="password"
          value={pwd.nova}
          onChange={(e) => setPwd({ ...pwd, nova: e.target.value })}
        />
      </div>
      <div>
        <Label>Repetir nova senha</Label>
        <Input
          type="password"
          value={pwd.repetir}
          onChange={(e) => setPwd({ ...pwd, repetir: e.target.value })}
        />
      </div>
      <Button onClick={onSave}>Salvar nova senha</Button>
    </>
  );
}
