import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/faltas")({
  component: Faltas,
});

function Faltas() {
  const { data } = useQuery({
    queryKey: ["faltas"],
    queryFn: async () => {
      const { data } = await supabase
        .from("produtos")
        .select("id,nome,estoque_atual,estoque_minimo,fornecedores(nome)")
        .eq("ativo", true);
      return (data ?? []).filter(
        (p: any) => Number(p.estoque_atual) <= Number(p.estoque_minimo),
      );
    },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Lista de Faltas</h1>
      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left">
            <tr>
              <th className="p-2">Produto</th>
              <th className="p-2">Atual</th>
              <th className="p-2">Mínimo</th>
              <th className="p-2">Fornecedor</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((p: any) => (
              <tr key={p.id} className="border-t">
                <td className="p-2">{p.nome}</td>
                <td className="p-2 text-destructive font-medium">{Number(p.estoque_atual)}</td>
                <td className="p-2">{Number(p.estoque_minimo)}</td>
                <td className="p-2">{p.fornecedores?.nome ?? "—"}</td>
              </tr>
            ))}
            {!data?.length && (
              <tr>
                <td colSpan={4} className="p-4 text-center text-muted-foreground">
                  Sem produtos em falta.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
