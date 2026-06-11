import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { useRole } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/categorias")({
  component: CategoriasPage,
});

function CategoriasPage() {
  const qc = useQueryClient();
  const { data: role } = useRole();
  const isAdmin = role === "admin";
  const [nome, setNome] = useState("");

  const { data: cats } = useQuery({
    queryKey: ["categorias"],
    queryFn: async () => {
      const { data } = await supabase.from("categorias").select("*").order("nome");
      return data ?? [];
    },
  });

  async function add() {
    if (!nome.trim()) return;
    const { error } = await supabase.from("categorias").insert({ nome: nome.trim() });
    if (error) return toast.error(error.message);
    setNome("");
    qc.invalidateQueries({ queryKey: ["categorias"] });
    toast.success("Categoria adicionada");
  }

  async function del(id: string) {
    if (!confirm("Excluir categoria?")) return;
    const { error } = await supabase.from("categorias").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["categorias"] });
  }

  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="text-2xl font-bold">Categorias</h1>
      {isAdmin && (
        <Card className="p-4 flex gap-2">
          <Input
            placeholder="Nome da categoria"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <Button onClick={add}>Adicionar</Button>
        </Card>
      )}
      <Card className="p-4">
        <ul className="divide-y">
          {cats?.map((c) => (
            <li key={c.id} className="flex justify-between items-center py-2">
              <span>{c.nome}</span>
              {isAdmin && (
                <Button variant="ghost" size="icon" onClick={() => del(c.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
          {!cats?.length && (
            <li className="py-4 text-sm text-muted-foreground">Nenhuma categoria.</li>
          )}
        </ul>
      </Card>
    </div>
  );
}
