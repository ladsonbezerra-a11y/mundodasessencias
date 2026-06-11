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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { useAuth } from "@/lib/use-auth";
import { Wallet, ArrowDownCircle, ArrowUpCircle, Lock } from "lucide-react";

export const Route = createFileRoute("/_authenticated/caixa")({
  component: CaixaPage,
});

function CaixaPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [openAbrir, setOpenAbrir] = useState(false);
  const [openFechar, setOpenFechar] = useState(false);
  const [openMov, setOpenMov] = useState<null | "sangria" | "suprimento">(null);

  const [abertura, setAbertura] = useState({ valor: 0, turno: "manha" as "manha" | "tarde" });
  const [movForm, setMovForm] = useState({ valor: 0, motivo: "" });
  const [valorContado, setValorContado] = useState(0);

  const { data: caixaAberto } = useQuery({
    queryKey: ["caixa-aberto", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("caixas")
        .select("*")
        .eq("status", "aberto")
        .eq("operador_id", user!.id)
        .maybeSingle();
      return data;
    },
  });

  const { data: vendasCaixa } = useQuery({
    queryKey: ["caixa-vendas", caixaAberto?.id],
    enabled: !!caixaAberto,
    queryFn: async () => {
      const { data } = await supabase
        .from("vendas")
        .select("id,total,status,venda_pagamentos(forma,valor)")
        .eq("caixa_id", caixaAberto!.id);
      return data ?? [];
    },
  });

  const { data: movs } = useQuery({
    queryKey: ["caixa-movs", caixaAberto?.id],
    enabled: !!caixaAberto,
    queryFn: async () => {
      const { data } = await supabase
        .from("caixa_movimentacoes")
        .select("*")
        .eq("caixa_id", caixaAberto!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: historico } = useQuery({
    queryKey: ["caixa-historico", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("caixas")
        .select("*")
        .eq("status", "fechado")
        .order("data_fechamento", { ascending: false })
        .limit(20);
      return data ?? [];
    },
  });

  const totals = computeTotals(vendasCaixa ?? [], movs ?? [], Number(caixaAberto?.valor_abertura ?? 0));

  async function abrirCaixa() {
    if (!user) return;
    if (abertura.valor < 0) return toast.error("Valor inválido");
    const { error } = await supabase.from("caixas").insert({
      operador_id: user.id,
      valor_abertura: abertura.valor,
      turno: abertura.turno,
    });
    if (error) return toast.error(error.message);
    toast.success("Caixa aberto");
    setOpenAbrir(false);
    setAbertura({ valor: 0, turno: "manha" });
    qc.invalidateQueries({ queryKey: ["caixa-aberto"] });
  }

  async function salvarMov() {
    if (!caixaAberto || !openMov) return;
    if (movForm.valor <= 0) return toast.error("Valor obrigatório");
    if (!movForm.motivo.trim()) return toast.error("Motivo obrigatório");
    const { error } = await supabase.from("caixa_movimentacoes").insert({
      caixa_id: caixaAberto.id,
      tipo: openMov,
      valor: movForm.valor,
      motivo: movForm.motivo.trim(),
      usuario_id: user?.id,
    });
    if (error) return toast.error(error.message);
    toast.success(openMov === "sangria" ? "Sangria registrada" : "Suprimento registrado");
    setOpenMov(null);
    setMovForm({ valor: 0, motivo: "" });
    qc.invalidateQueries({ queryKey: ["caixa-movs"] });
  }

  async function fecharCaixa() {
    if (!caixaAberto) return;
    const diferenca = valorContado - totals.esperadoDinheiro;
    const { error } = await supabase
      .from("caixas")
      .update({
        status: "fechado",
        data_fechamento: new Date().toISOString(),
        total_dinheiro: totals.dinheiro,
        total_pix: totals.pix,
        total_credito: totals.credito,
        total_debito: totals.debito,
        total_sangria: totals.sangria,
        total_suprimento: totals.suprimento,
        valor_esperado: totals.esperadoDinheiro,
        valor_informado: valorContado,
        diferenca,
      })
      .eq("id", caixaAberto.id);
    if (error) return toast.error(error.message);
    toast.success("Caixa fechado");
    setOpenFechar(false);
    setValorContado(0);
    qc.invalidateQueries({ queryKey: ["caixa-aberto"] });
    qc.invalidateQueries({ queryKey: ["caixa-historico"] });
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <Wallet className="h-6 w-6" /> Caixa
      </h1>

      {!caixaAberto && (
        <Card className="p-6 text-center space-y-3">
          <p className="text-muted-foreground">Nenhum caixa aberto no momento.</p>
          <Button onClick={() => setOpenAbrir(true)}>Abrir caixa</Button>
        </Card>
      )}

      {caixaAberto && (
        <>
          <Card className="p-4 grid sm:grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Abertura" value={formatCurrency(caixaAberto.valor_abertura)} />
            <Stat label="Dinheiro (vendas)" value={formatCurrency(totals.dinheiro)} />
            <Stat label="PIX" value={formatCurrency(totals.pix)} />
            <Stat label="Crédito + Débito" value={formatCurrency(totals.credito + totals.debito)} />
            <Stat label="Sangrias" value={"- " + formatCurrency(totals.sangria)} />
            <Stat label="Suprimentos" value={"+ " + formatCurrency(totals.suprimento)} />
            <Stat label="Esperado em dinheiro" value={formatCurrency(totals.esperadoDinheiro)} highlight />
            <div className="flex items-end justify-end gap-2">
              <Button variant="outline" onClick={() => setOpenMov("sangria")}>
                <ArrowDownCircle className="h-4 w-4 mr-1" /> Sangria
              </Button>
              <Button variant="outline" onClick={() => setOpenMov("suprimento")}>
                <ArrowUpCircle className="h-4 w-4 mr-1" /> Suprimento
              </Button>
              <Button onClick={() => setOpenFechar(true)}>
                <Lock className="h-4 w-4 mr-1" /> Fechar caixa
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold mb-2">Movimentações</h2>
            {(movs ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma movimentação ainda.</p>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {movs!.map((m: any) => (
                    <tr key={m.id} className="border-t">
                      <td className="p-2 capitalize">{m.tipo}</td>
                      <td className="p-2 text-muted-foreground">{m.motivo}</td>
                      <td className="p-2 text-right">{formatCurrency(m.valor)}</td>
                      <td className="p-2 text-right text-xs text-muted-foreground">
                        {formatDateTime(m.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}

      <Card className="p-4">
        <h2 className="font-semibold mb-2">Histórico de fechamentos</h2>
        {(historico ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem registros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-2">Abertura</th>
                  <th className="p-2">Fechamento</th>
                  <th className="p-2 text-right">Esperado</th>
                  <th className="p-2 text-right">Informado</th>
                  <th className="p-2 text-right">Diferença</th>
                </tr>
              </thead>
              <tbody>
                {historico!.map((c: any) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-2">{formatDateTime(c.data_abertura)}</td>
                    <td className="p-2">{formatDateTime(c.data_fechamento)}</td>
                    <td className="p-2 text-right">{formatCurrency(c.valor_esperado)}</td>
                    <td className="p-2 text-right">{formatCurrency(c.valor_informado ?? 0)}</td>
                    <td
                      className={
                        "p-2 text-right " +
                        (Number(c.diferenca ?? 0) === 0
                          ? ""
                          : Number(c.diferenca) < 0
                            ? "text-destructive"
                            : "text-emerald-600")
                      }
                    >
                      {formatCurrency(c.diferenca ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Modal abrir */}
      <Dialog open={openAbrir} onOpenChange={setOpenAbrir}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Abrir caixa</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Valor inicial (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={abertura.valor}
                onChange={(e) => setAbertura({ ...abertura, valor: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Turno</Label>
              <select
                value={abertura.turno}
                onChange={(e) =>
                  setAbertura({ ...abertura, turno: e.target.value as "manha" | "tarde" })
                }
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              >
                <option value="manha">Manhã</option>
                <option value="tarde">Tarde</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpenAbrir(false)}>Cancelar</Button>
            <Button onClick={abrirCaixa}>Abrir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal sangria/suprimento */}
      <Dialog open={!!openMov} onOpenChange={(o) => !o && setOpenMov(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{openMov === "sangria" ? "Sangria" : "Suprimento"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={movForm.valor}
                onChange={(e) => setMovForm({ ...movForm, valor: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Motivo</Label>
              <Input
                value={movForm.motivo}
                onChange={(e) => setMovForm({ ...movForm, motivo: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpenMov(null)}>Cancelar</Button>
            <Button onClick={salvarMov}>Confirmar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal fechar */}
      <Dialog open={openFechar} onOpenChange={setOpenFechar}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Fechar caixa</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            <Row label="Abertura" value={formatCurrency(caixaAberto?.valor_abertura ?? 0)} />
            <Row label="Vendas em dinheiro" value={formatCurrency(totals.dinheiro)} />
            <Row label="Suprimentos" value={formatCurrency(totals.suprimento)} />
            <Row label="Sangrias" value={"- " + formatCurrency(totals.sangria)} />
            <Row label="Esperado em caixa" value={formatCurrency(totals.esperadoDinheiro)} bold />
            <div className="pt-2">
              <Label>Valor contado em dinheiro</Label>
              <Input
                type="number"
                step="0.01"
                value={valorContado}
                onChange={(e) => setValorContado(Number(e.target.value))}
              />
            </div>
            <Row
              label="Diferença"
              value={formatCurrency(valorContado - totals.esperadoDinheiro)}
              bold
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpenFechar(false)}>Cancelar</Button>
            <Button onClick={fecharCaixa}>Confirmar fechamento</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function computeTotals(vendas: any[], movs: any[], abertura: number) {
  let dinheiro = 0, pix = 0, credito = 0, debito = 0;
  for (const v of vendas) {
    if (v.status !== "concluida") continue;
    for (const p of v.venda_pagamentos ?? []) {
      const val = Number(p.valor);
      if (p.forma === "dinheiro") dinheiro += val;
      else if (p.forma === "pix") pix += val;
      else if (p.forma === "credito") credito += val;
      else if (p.forma === "debito") debito += val;
    }
  }
  let sangria = 0, suprimento = 0;
  for (const m of movs) {
    if (m.tipo === "sangria") sangria += Number(m.valor);
    else if (m.tipo === "suprimento") suprimento += Number(m.valor);
  }
  const esperadoDinheiro = abertura + dinheiro + suprimento - sangria;
  return { dinheiro, pix, credito, debito, sangria, suprimento, esperadoDinheiro };
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={highlight ? "text-lg font-bold text-primary" : "text-lg font-semibold"}>
        {value}
      </div>
    </div>
  );
}
function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={bold ? "font-semibold" : "text-muted-foreground"}>{label}</span>
      <span className={bold ? "font-semibold" : ""}>{value}</span>
    </div>
  );
}
