import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Pencil, Trash2, Plus, Image as ImageIcon, AlertTriangle } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { useRole } from "@/lib/use-auth";
import { uploadProdutoFoto, getProdutoFotoUrl } from "@/lib/photo";

export const Route = createFileRoute("/_authenticated/produtos")({
  component: ProdutosPage,
});

type Produto = {
  id: string;
  nome: string;
  descricao: string | null;
  codigo_barras: string | null;
  categoria_id: string | null;
  fornecedor_id: string | null;
  preco_custo: number;
  preco_venda: number;
  estoque_atual: number;
  estoque_minimo: number;
  unidade: string;
  ativo: boolean;
  foto_url: string | null;
};

const empty: Partial<Produto> = {
  nome: "",
  descricao: "",
  codigo_barras: "",
  categoria_id: null,
  fornecedor_id: null,
  preco_custo: 0,
  preco_venda: 0,
  estoque_atual: 0,
  estoque_minimo: 0,
  unidade: "un",
  ativo: true,
  foto_url: null,
};

function ProdutosPage() {
  const qc = useQueryClient();
  const { data: role } = useRole();
  const isAdmin = role === "admin";
  const [query, setQuery] = useState("");
  const [filterCat, setFilterCat] = useState<string>("");
  const [filterLow, setFilterLow] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Produto> | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: produtos } = useQuery({
    queryKey: ["produtos"],
    queryFn: async () => {
      const { data } = await supabase.from("produtos").select("*").order("nome");
      return (data ?? []) as Produto[];
    },
  });
  const { data: categorias } = useQuery({
    queryKey: ["categorias"],
    queryFn: async () => (await supabase.from("categorias").select("id,nome").order("nome")).data ?? [],
  });
  const { data: fornecedores } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: async () => (await supabase.from("fornecedores").select("id,nome").order("nome")).data ?? [],
  });

  const filtered = useMemo(() => {
    let list = produtos ?? [];
    if (query) {
      const q = query.toLowerCase();
      list = list.filter(
        (p) =>
          p.nome.toLowerCase().includes(q) ||
          (p.codigo_barras ?? "").toLowerCase().includes(q),
      );
    }
    if (filterCat) list = list.filter((p) => p.categoria_id === filterCat);
    if (filterLow) list = list.filter((p) => Number(p.estoque_atual) <= Number(p.estoque_minimo));
    return list;
  }, [produtos, query, filterCat, filterLow]);

  function openNew() {
    setEditing({ ...empty });
    setFile(null);
    setOpen(true);
  }
  function openEdit(p: Produto) {
    setEditing({ ...p });
    setFile(null);
    setOpen(true);
  }

  async function save() {
    if (!editing) return;
    if (!editing.nome?.trim()) return toast.error("Nome é obrigatório");
    setSaving(true);
    try {
      let foto_url = editing.foto_url ?? null;
      if (file) foto_url = await uploadProdutoFoto(file);
      const payload = {
        nome: editing.nome.trim(),
        descricao: editing.descricao || null,
        codigo_barras: editing.codigo_barras || null,
        categoria_id: editing.categoria_id || null,
        fornecedor_id: editing.fornecedor_id || null,
        preco_custo: Number(editing.preco_custo) || 0,
        preco_venda: Number(editing.preco_venda) || 0,
        estoque_atual: Number(editing.estoque_atual) || 0,
        estoque_minimo: Number(editing.estoque_minimo) || 0,
        unidade: editing.unidade || "un",
        ativo: editing.ativo ?? true,
        foto_url,
      };
      const { error } = editing.id
        ? await supabase.from("produtos").update(payload).eq("id", editing.id)
        : await supabase.from("produtos").insert(payload);
      if (error) throw error;
      toast.success(editing.id ? "Produto atualizado" : "Produto criado");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["produtos"] });
    } catch (e: any) {
      toast.error(e.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  async function del(p: Produto) {
    if (!confirm(`Excluir o produto "${p.nome}"?`)) return;
    const { error } = await supabase.from("produtos").delete().eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Produto excluído");
    qc.invalidateQueries({ queryKey: ["produtos"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Produtos</h1>
        {isAdmin && (
          <Button onClick={openNew}>
            <Plus className="h-4 w-4 mr-1" /> Novo produto
          </Button>
        )}
      </div>

      <Card className="p-3 flex flex-wrap gap-2 items-center">
        <Input
          placeholder="Buscar por nome ou código de barras"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="max-w-xs"
        />
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="h-9 rounded-md border bg-background px-2 text-sm"
        >
          <option value="">Todas as categorias</option>
          {categorias?.map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={filterLow}
            onChange={(e) => setFilterLow(e.target.checked)}
          />
          Somente abaixo do mínimo
        </label>
      </Card>

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-3">Produto</th>
              <th className="p-3">Cód. barras</th>
              {isAdmin && <th className="p-3 text-right">Custo</th>}
              <th className="p-3 text-right">Venda</th>
              <th className="p-3 text-right">Estoque</th>
              <th className="p-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  Nenhum produto encontrado.
                </td>
              </tr>
            )}
            {filtered.map((p) => {
              const low = Number(p.estoque_atual) <= Number(p.estoque_minimo);
              return (
                <tr key={p.id} className="border-t">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <ProdutoThumb path={p.foto_url} />
                      <div>
                        <div className="font-medium">{p.nome}</div>
                        {!p.ativo && (
                          <Badge variant="secondary" className="mt-1">Inativo</Badge>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-3 text-muted-foreground">{p.codigo_barras ?? "—"}</td>
                  {isAdmin && (
                    <td className="p-3 text-right">{formatCurrency(p.preco_custo)}</td>
                  )}
                  <td className="p-3 text-right font-medium">{formatCurrency(p.preco_venda)}</td>
                  <td className="p-3 text-right">
                    <span className={low ? "text-destructive font-semibold" : ""}>
                      {Number(p.estoque_atual)} {p.unidade}
                    </span>
                    {low && (
                      <AlertTriangle className="inline h-3.5 w-3.5 ml-1 text-destructive" />
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {isAdmin && (
                      <>
                        <Button size="icon" variant="ghost" onClick={() => openEdit(p)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => del(p)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Editar produto" : "Novo produto"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <Label>Nome *</Label>
                <Input
                  value={editing.nome ?? ""}
                  onChange={(e) => setEditing({ ...editing, nome: e.target.value })}
                />
              </div>
              <div className="md:col-span-2">
                <Label>Descrição</Label>
                <Textarea
                  value={editing.descricao ?? ""}
                  onChange={(e) => setEditing({ ...editing, descricao: e.target.value })}
                />
              </div>
              <div>
                <Label>Código de barras</Label>
                <Input
                  value={editing.codigo_barras ?? ""}
                  onChange={(e) => setEditing({ ...editing, codigo_barras: e.target.value })}
                />
              </div>
              <div>
                <Label>Unidade</Label>
                <Input
                  value={editing.unidade ?? "un"}
                  onChange={(e) => setEditing({ ...editing, unidade: e.target.value })}
                />
              </div>
              <div>
                <Label>Categoria</Label>
                <select
                  value={editing.categoria_id ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, categoria_id: e.target.value || null })
                  }
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                >
                  <option value="">—</option>
                  {categorias?.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Fornecedor</Label>
                <select
                  value={editing.fornecedor_id ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, fornecedor_id: e.target.value || null })
                  }
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                >
                  <option value="">—</option>
                  {fornecedores?.map((f: any) => (
                    <option key={f.id} value={f.id}>{f.nome}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Preço de custo (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.preco_custo ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, preco_custo: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <Label>Preço de venda (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.preco_venda ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, preco_venda: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <Label>Estoque atual</Label>
                <Input
                  type="number"
                  value={editing.estoque_atual ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, estoque_atual: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <Label>Estoque mínimo</Label>
                <Input
                  type="number"
                  value={editing.estoque_minimo ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, estoque_minimo: Number(e.target.value) })
                  }
                />
              </div>
              <div className="md:col-span-2">
                <Label>Foto</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
                {editing.foto_url && !file && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Foto atual mantida. Envie outra para substituir.
                  </div>
                )}
              </div>
              <label className="flex items-center gap-2 md:col-span-2 text-sm">
                <input
                  type="checkbox"
                  checked={editing.ativo ?? true}
                  onChange={(e) => setEditing({ ...editing, ativo: e.target.checked })}
                />
                Produto ativo
              </label>
              {editing.preco_venda && editing.preco_custo ? (
                <div className="text-xs text-muted-foreground md:col-span-2">
                  Margem:{" "}
                  {Number(editing.preco_custo) > 0
                    ? (
                        ((Number(editing.preco_venda) - Number(editing.preco_custo)) /
                          Number(editing.preco_custo)) *
                        100
                      ).toFixed(1) + "%"
                    : "—"}
                </div>
              ) : null}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProdutoThumb({ path }: { path: string | null }) {
  const { data: url } = useQuery({
    queryKey: ["foto", path],
    enabled: !!path,
    queryFn: () => getProdutoFotoUrl(path),
  });
  if (!path) {
    return (
      <div className="h-10 w-10 rounded bg-muted flex items-center justify-center">
        <ImageIcon className="h-4 w-4 text-muted-foreground" />
      </div>
    );
  }
  return (
    <div className="h-10 w-10 rounded bg-muted overflow-hidden">
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
    </div>
  );
}
