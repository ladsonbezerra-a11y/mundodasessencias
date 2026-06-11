import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { useRole } from "@/lib/use-auth";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { AlertTriangle, ShoppingCart, Wallet, Package, TrendingUp } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function Dashboard() {
  const { data: role } = useRole();
  const isAdmin = role === "admin";

  const { data: vendasHoje } = useQuery({
    queryKey: ["dash", "vendas-hoje"],
    queryFn: async () => {
      const since = startOfDay().toISOString();
      const { data } = await supabase
        .from("vendas")
        .select("total")
        .gte("created_at", since)
        .eq("status", "concluida");
      const total = (data ?? []).reduce((s, v) => s + Number(v.total), 0);
      return { total, count: data?.length ?? 0 };
    },
  });

  const { data: faturamentoPeriodo } = useQuery({
    queryKey: ["dash", "fat-periodo"],
    queryFn: async () => {
      const semana = new Date();
      semana.setDate(semana.getDate() - 7);
      const mes = new Date();
      mes.setDate(mes.getDate() - 30);
      const [w, m] = await Promise.all([
        supabase.from("vendas").select("total").gte("created_at", semana.toISOString()).eq("status", "concluida"),
        supabase.from("vendas").select("total,created_at").gte("created_at", mes.toISOString()).eq("status", "concluida"),
      ]);
      const totalSemana = (w.data ?? []).reduce((s, v) => s + Number(v.total), 0);
      const totalMes = (m.data ?? []).reduce((s, v) => s + Number(v.total), 0);
      const countMes = m.data?.length ?? 0;
      const ticket = countMes > 0 ? totalMes / countMes : 0;

      // série diária 30d
      const byDay = new Map<string, number>();
      for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const k = d.toISOString().slice(0, 10);
        byDay.set(k, 0);
      }
      (m.data ?? []).forEach((v) => {
        const k = v.created_at.slice(0, 10);
        byDay.set(k, (byDay.get(k) ?? 0) + Number(v.total));
      });
      const serie = Array.from(byDay.entries()).map(([d, v]) => ({
        dia: d.slice(8, 10) + "/" + d.slice(5, 7),
        total: v,
      }));
      return { totalSemana, totalMes, ticket, serie };
    },
  });

  const { data: estoque } = useQuery({
    queryKey: ["dash", "estoque"],
    queryFn: async () => {
      const { data } = await supabase
        .from("produtos")
        .select("estoque_atual,preco_custo,estoque_minimo,nome,id,foto_url")
        .eq("ativo", true);
      const items = data ?? [];
      const total = items.reduce((s, p) => s + Number(p.estoque_atual), 0);
      const valor = items.reduce(
        (s, p) => s + Number(p.estoque_atual) * Number(p.preco_custo),
        0,
      );
      const baixos = items.filter(
        (p) => Number(p.estoque_atual) <= Number(p.estoque_minimo),
      );
      return { total, valor, baixos };
    },
  });

  const { data: topProdutos } = useQuery({
    queryKey: ["dash", "top-produtos"],
    queryFn: async () => {
      const since = new Date();
      since.setDate(since.getDate() - 30);
      const { data } = await supabase
        .from("venda_itens")
        .select("quantidade,produto_id,produtos(nome),vendas!inner(created_at,status)")
        .gte("vendas.created_at", since.toISOString())
        .eq("vendas.status", "concluida");
      const map = new Map<string, { nome: string; qtd: number }>();
      (data ?? []).forEach((r: any) => {
        const nome = r.produtos?.nome ?? "—";
        const cur = map.get(r.produto_id) ?? { nome, qtd: 0 };
        cur.qtd += Number(r.quantidade);
        map.set(r.produto_id, cur);
      });
      return Array.from(map.values())
        .sort((a, b) => b.qtd - a.qtd)
        .slice(0, 5);
    },
  });

  const { data: caixaAberto } = useQuery({
    queryKey: ["dash", "caixa"],
    queryFn: async () => {
      const { data } = await supabase
        .from("caixas")
        .select("id,turno,operador_id,profiles:operador_id(nome)")
        .eq("status", "aberto")
        .order("data_abertura", { ascending: false });
      return data ?? [];
    },
  });

  const { data: lucroMes } = useQuery({
    queryKey: ["dash", "lucro-mes"],
    enabled: isAdmin,
    queryFn: async () => {
      const since = new Date();
      since.setDate(since.getDate() - 30);
      const { data } = await supabase
        .from("venda_itens")
        .select(
          "quantidade,preco_unitario,produtos(preco_custo),vendas!inner(status,created_at)",
        )
        .gte("vendas.created_at", since.toISOString())
        .eq("vendas.status", "concluida");
      let lucro = 0;
      (data ?? []).forEach((r: any) => {
        const custo = Number(r.produtos?.preco_custo ?? 0);
        lucro += (Number(r.preco_unitario) - custo) * Number(r.quantidade);
      });
      return lucro;
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        <Stat
          icon={<ShoppingCart className="h-4 w-4" />}
          label="Vendas Hoje"
          value={formatCurrency(vendasHoje?.total ?? 0)}
          sub={`${vendasHoje?.count ?? 0} vendas`}
        />
        <Stat
          icon={<TrendingUp className="h-4 w-4" />}
          label="Faturamento 7 dias"
          value={formatCurrency(faturamentoPeriodo?.totalSemana ?? 0)}
        />
        <Stat
          icon={<TrendingUp className="h-4 w-4" />}
          label="Faturamento 30 dias"
          value={formatCurrency(faturamentoPeriodo?.totalMes ?? 0)}
          sub={`Ticket médio: ${formatCurrency(faturamentoPeriodo?.ticket ?? 0)}`}
        />
        <Stat
          icon={<Package className="h-4 w-4" />}
          label="Valor em Estoque"
          value={formatCurrency(estoque?.valor ?? 0)}
          sub={`${(estoque?.total ?? 0).toFixed(0)} itens`}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-4 md:col-span-2">
          <div className="font-medium mb-2">Vendas últimos 30 dias</div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={faturamentoPeriodo?.serie ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="dia" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip
                  formatter={(v: any) => formatCurrency(Number(v))}
                  labelStyle={{ color: "hsl(var(--foreground))" }}
                />
                <Line
                  type="monotone"
                  dataKey="total"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <div className="font-medium mb-2 flex items-center gap-2">
            <Wallet className="h-4 w-4" /> Status do Caixa
          </div>
          {caixaAberto && caixaAberto.length > 0 ? (
            <ul className="text-sm space-y-2">
              {caixaAberto.map((c: any) => (
                <li key={c.id} className="rounded-md bg-accent/40 p-2">
                  <div className="font-medium capitalize">Turno {c.turno}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.profiles?.nome ?? "—"}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum caixa aberto.</p>
          )}
          {isAdmin && (
            <div className="mt-4 pt-4 border-t">
              <div className="text-xs text-muted-foreground">Lucro estimado (30d)</div>
              <div className="text-xl font-bold text-primary">
                {formatCurrency(lucroMes ?? 0)}
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <div className="font-medium mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive" /> Estoque Baixo
          </div>
          {estoque?.baixos.length ? (
            <ul className="space-y-2">
              {estoque.baixos.slice(0, 10).map((p) => (
                <li
                  key={p.id}
                  className="flex justify-between items-center text-sm border-b pb-1 last:border-0"
                >
                  <span className="truncate">{p.nome}</span>
                  <span className="text-destructive font-medium">
                    {Number(p.estoque_atual)} / {Number(p.estoque_minimo)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Tudo em ordem.</p>
          )}
        </Card>

        <Card className="p-4">
          <div className="font-medium mb-3">Top 5 Produtos (30d)</div>
          {topProdutos && topProdutos.length > 0 ? (
            <ul className="space-y-2">
              {topProdutos.map((p, i) => (
                <li key={i} className="flex justify-between text-sm border-b pb-1 last:border-0">
                  <span className="truncate">
                    {i + 1}. {p.nome}
                  </span>
                  <span className="font-medium">{p.qtd.toFixed(0)} un</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Sem vendas no período.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted-foreground flex items-center gap-1">
        {icon} {label}
      </div>
      <div className="text-xl font-bold mt-1">{value}</div>
      {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
    </Card>
  );
}
