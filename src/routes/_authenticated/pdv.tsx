import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { formatCurrency, formaPagamentoLabel } from "@/lib/format";
import { useAuth } from "@/lib/use-auth";
import { Trash2, Plus, Minus, Printer, ShoppingCart, X, FileText } from "lucide-react";
import logo from "@/assets/logo.jpeg.asset.json";

export const Route = createFileRoute("/_authenticated/pdv")({
  component: PDVPage,
});

type Forma = "dinheiro" | "pix" | "credito" | "debito";

type Produto = {
  id: string;
  nome: string;
  preco_venda: number;
  estoque_atual: number;
  codigo_barras: string | null;
  ativo: boolean;
};

type Item = { produto: Produto; qty: number };
type Pag = { forma: Forma; valor: number };

function PDVPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [busca, setBusca] = useState("");
  const [cart, setCart] = useState<Item[]>([]);
  const [clienteId, setClienteId] = useState<string>("");
  const [descTipo, setDescTipo] = useState<"R$" | "%">("R$");
  const [descValor, setDescValor] = useState(0);
  const [pags, setPags] = useState<Pag[]>([]);
  const [novoPag, setNovoPag] = useState<{ forma: Forma; valor: number }>({
    forma: "dinheiro",
    valor: 0,
  });
  const [finalizando, setFinalizando] = useState(false);
  const [reciboVenda, setReciboVenda] = useState<any>(null);
  const [orcamento, setOrcamento] = useState<any>(null);
  const [clienteSelecionado, setClienteSelecionado] = useState<{ id: string; nome: string } | null>(null);
  const buscaRef = useRef<HTMLInputElement>(null);

  const { data: caixaAberto } = useQuery({
    queryKey: ["caixa-aberto", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("caixas")
        .select("id,valor_abertura")
        .eq("status", "aberto")
        .eq("operador_id", user!.id)
        .maybeSingle();
      return data;
    },
  });

  const { data: produtos } = useQuery({
    queryKey: ["pdv-produtos", busca],
    queryFn: async () => {
      let q = supabase
        .from("produtos")
        .select("id,nome,preco_venda,estoque_atual,codigo_barras,ativo")
        .eq("ativo", true)
        .order("nome")
        .limit(20);
      if (busca.trim()) {
        q = supabase
          .from("produtos")
          .select("id,nome,preco_venda,estoque_atual,codigo_barras,ativo")
          .eq("ativo", true)
          .or(`nome.ilike.%${busca}%,codigo_barras.eq.${busca}`)
          .limit(20);
      }
      const { data } = await q;
      return (data ?? []) as Produto[];
    },
  });

  const subtotal = cart.reduce((s, i) => s + Number(i.produto.preco_venda) * i.qty, 0);
  const descontoR =
    descTipo === "%" ? (subtotal * Math.max(0, descValor)) / 100 : Math.max(0, descValor);
  const total = Math.max(0, subtotal - descontoR);
  const totalPago = pags.reduce((s, p) => s + p.valor, 0);
  const restante = Math.max(0, total - totalPago);
  const troco = Math.max(0, totalPago - total);

  function addProduto(p: Produto) {
    setCart((cur) => {
      const i = cur.findIndex((x) => x.produto.id === p.id);
      if (i >= 0) {
        const copy = [...cur];
        copy[i] = { ...copy[i], qty: copy[i].qty + 1 };
        return copy;
      }
      return [...cur, { produto: p, qty: 1 }];
    });
  }
  function changeQty(id: string, delta: number) {
    setCart((cur) =>
      cur
        .map((i) => (i.produto.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
  }
  function removeItem(id: string) {
    setCart((cur) => cur.filter((i) => i.produto.id !== id));
  }
  function addPag() {
    if (novoPag.valor <= 0) return toast.error("Informe o valor do pagamento");
    setPags((cur) => [...cur, novoPag]);
    setNovoPag({ forma: "dinheiro", valor: 0 });
  }
  function removePag(idx: number) {
    setPags((cur) => cur.filter((_, i) => i !== idx));
  }

  async function finalizar() {
    if (!user) return;
    if (!caixaAberto) return toast.error("Abra o caixa antes de vender");
    if (cart.length === 0) return toast.error("Adicione itens ao carrinho");
    if (pags.length === 0) return toast.error("Informe a forma de pagamento");
    if (totalPago < total) return toast.error("Valor pago menor que o total");

    setFinalizando(true);
    try {
      const { data: vendaIns, error: e1 } = await supabase
        .from("vendas")
        .insert({
          cliente_id: clienteId || null,
          vendedor_id: user.id,
          caixa_id: caixaAberto.id,
          subtotal,
          desconto: descontoR,
          total,
          status: "concluida",
        })
        .select("id,numero")
        .single();
      if (e1 || !vendaIns) throw new Error(e1?.message ?? "Erro ao criar venda");

      const itensPayload = cart.map((i) => ({
        venda_id: vendaIns.id,
        produto_id: i.produto.id,
        quantidade: i.qty,
        preco_unitario: Number(i.produto.preco_venda),
        subtotal: Number(i.produto.preco_venda) * i.qty,
      }));
      const { error: e2 } = await supabase.from("venda_itens").insert(itensPayload);
      if (e2) throw new Error(e2.message);

      const pagPayload = pags.map((p) => ({
        venda_id: vendaIns.id,
        forma: p.forma,
        valor: p.valor,
      }));
      const { error: e3 } = await supabase.from("venda_pagamentos").insert(pagPayload);
      if (e3) throw new Error(e3.message);

      setReciboVenda({
        numero: vendaIns.numero,
        itens: cart,
        subtotal,
        desconto: descontoR,
        total,
        pagamentos: pags,
        troco,
        data: new Date(),
      });
      toast.success(`Venda #${vendaIns.numero} concluída`);
      setCart([]);
      setPags([]);
      setDescValor(0);
      setClienteId("");
      setClienteSelecionado(null);
      qc.invalidateQueries({ queryKey: ["produtos"] });
      qc.invalidateQueries({ queryKey: ["pdv-produtos"] });
    } catch (e: any) {
      toast.error(e.message ?? "Erro ao finalizar venda");
    } finally {
      setFinalizando(false);
    }
  }

  function gerarOrcamento() {
    if (cart.length === 0) return toast.error("Adicione itens ao carrinho");
    const emissao = new Date();
    const validade = new Date(emissao);
    validade.setDate(validade.getDate() + 7);
    setOrcamento({
      itens: cart,
      subtotal,
      desconto: descontoR,
      total,
      cliente: clienteSelecionado?.nome ?? null,
      emissao,
      validade,
    });
  }

  // Atalhos
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        buscaRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        finalizar();
      } else if (e.key === "Escape" && cart.length > 0) {
        setCart((c) => c.slice(0, -1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!caixaAberto) {
    return (
      <Card className="p-6 text-center space-y-3">
        <h1 className="text-xl font-bold">PDV bloqueado</h1>
        <p className="text-muted-foreground">
          É necessário abrir o caixa antes de iniciar vendas.
        </p>
        <Link to="/caixa">
          <Button>Ir para o Caixa</Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="grid lg:grid-cols-[1fr_400px] gap-4">
      {/* Esquerda: busca + lista */}
      <div className="space-y-3">
        <Card className="p-3">
          <Input
            ref={buscaRef}
            autoFocus
            placeholder="Buscar por nome ou código de barras (F2)"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && produtos && produtos.length > 0) {
                addProduto(produtos[0]);
                setBusca("");
              }
            }}
          />
        </Card>
        <Card className="p-0 overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              {(produtos ?? []).map((p) => (
                <tr key={p.id} className="border-t hover:bg-accent/30">
                  <td className="p-2">
                    <div className="font-medium">{p.nome}</div>
                    <div className="text-xs text-muted-foreground">
                      Estoque: {Number(p.estoque_atual)}
                    </div>
                  </td>
                  <td className="p-2 text-right">{formatCurrency(p.preco_venda)}</td>
                  <td className="p-2 text-right">
                    <Button size="sm" onClick={() => addProduto(p)}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
              {produtos && produtos.length === 0 && (
                <tr>
                  <td className="p-4 text-center text-muted-foreground">
                    Nenhum produto encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>

      {/* Direita: carrinho */}
      <Card className="p-3 flex flex-col h-fit lg:sticky lg:top-4">
        <div className="flex items-center gap-2 mb-2">
          <ShoppingCart className="h-5 w-5" />
          <h2 className="font-semibold">Carrinho</h2>
        </div>
        <div className="space-y-1 max-h-72 overflow-y-auto">
          {cart.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">Vazio</p>
          )}
          {cart.map((i) => (
            <div key={i.produto.id} className="flex items-center gap-2 text-sm">
              <div className="flex-1 truncate">{i.produto.nome}</div>
              <Button size="icon" variant="ghost" onClick={() => changeQty(i.produto.id, -1)}>
                <Minus className="h-3 w-3" />
              </Button>
              <span className="w-6 text-center">{i.qty}</span>
              <Button size="icon" variant="ghost" onClick={() => changeQty(i.produto.id, 1)}>
                <Plus className="h-3 w-3" />
              </Button>
              <div className="w-20 text-right">
                {formatCurrency(Number(i.produto.preco_venda) * i.qty)}
              </div>
              <Button size="icon" variant="ghost" onClick={() => removeItem(i.produto.id)}>
                <Trash2 className="h-3 w-3 text-destructive" />
              </Button>
            </div>
          ))}
        </div>

        <div className="border-t mt-3 pt-3 space-y-2 text-sm">
          <div>
            <Label>Cliente</Label>
            <ClienteCombobox
              selecionado={clienteSelecionado}
              onSelect={(c) => {
                setClienteSelecionado(c);
                setClienteId(c?.id ?? "");
              }}
            />
          </div>
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatCurrency(subtotal)}</span>
          </div>
          <div className="flex items-center gap-1">
            <Label className="flex-1">Desconto</Label>
            <select
              value={descTipo}
              onChange={(e) => setDescTipo(e.target.value as any)}
              className="h-8 rounded border bg-background px-1 text-xs"
            >
              <option>R$</option>
              <option>%</option>
            </select>
            <Input
              type="number"
              step="0.01"
              className="h-8 w-24"
              value={descValor}
              onChange={(e) => setDescValor(Number(e.target.value))}
            />
          </div>
          <div className="flex justify-between font-bold text-lg">
            <span>Total</span>
            <span className="text-primary">{formatCurrency(total)}</span>
          </div>

          <div className="border-t pt-2 space-y-1">
            <div className="text-xs text-muted-foreground">Pagamentos</div>
            {pags.map((p, i) => (
              <div key={i} className="flex items-center text-sm">
                <span className="flex-1">{formaPagamentoLabel[p.forma]}</span>
                <span>{formatCurrency(p.valor)}</span>
                <Button size="icon" variant="ghost" onClick={() => removePag(i)}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))}
            <div className="flex items-center gap-1">
              <select
                value={novoPag.forma}
                onChange={(e) =>
                  setNovoPag({ ...novoPag, forma: e.target.value as Forma })
                }
                className="h-8 rounded border bg-background px-1 text-xs"
              >
                <option value="dinheiro">Dinheiro</option>
                <option value="pix">PIX</option>
                <option value="debito">Débito</option>
                <option value="credito">Crédito</option>
              </select>
              <Input
                type="number"
                step="0.01"
                className="h-8"
                placeholder="Valor"
                value={novoPag.valor || ""}
                onChange={(e) => setNovoPag({ ...novoPag, valor: Number(e.target.value) })}
              />
              <Button
                size="sm"
                variant="outline"
                type="button"
                onClick={() => setNovoPag({ ...novoPag, valor: restante })}
              >
                Resto
              </Button>
              <Button size="sm" onClick={addPag}>+</Button>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Pago: {formatCurrency(totalPago)}</span>
              {troco > 0 ? (
                <span>Troco: {formatCurrency(troco)}</span>
              ) : (
                <span>Falta: {formatCurrency(restante)}</span>
              )}
            </div>
          </div>

          <Button className="w-full" disabled={finalizando} onClick={finalizar}>
            {finalizando ? "Finalizando..." : "Finalizar venda (F4)"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={gerarOrcamento}
          >
            <FileText className="h-4 w-4 mr-1" /> Gerar orçamento
          </Button>
        </div>
      </Card>

      {reciboVenda && (
        <ReciboModal venda={reciboVenda} onClose={() => setReciboVenda(null)} />
      )}
      {orcamento && (
        <OrcamentoModal data={orcamento} onClose={() => setOrcamento(null)} />
      )}
    </div>
  );
}

function ClienteCombobox({
  selecionado,
  onSelect,
}: {
  selecionado: { id: string; nome: string } | null;
  onSelect: (c: { id: string; nome: string } | null) => void;
}) {
  const [termo, setTermo] = useState("");
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(termo.trim()), 200);
    return () => clearTimeout(t);
  }, [termo]);

  const { data: resultados } = useQuery({
    queryKey: ["clientes-busca", debounced],
    enabled: debounced.length >= 2,
    queryFn: async () => {
      const { data } = await supabase
        .from("clientes")
        .select("id,nome,cpf_cnpj")
        .or(`nome.ilike.%${debounced}%,cpf_cnpj.ilike.%${debounced}%`)
        .order("nome")
        .limit(8);
      return data ?? [];
    },
  });

  if (selecionado) {
    return (
      <div className="flex items-center gap-2 h-9 rounded-md border bg-background px-2 text-sm">
        <span className="flex-1 truncate">{selecionado.nome}</span>
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Remover cliente"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <Input
        value={termo}
        onChange={(e) => {
          setTermo(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Buscar cliente por nome ou CPF…"
        className="h-9"
      />
      {open && debounced.length >= 2 && (
        <div className="absolute z-10 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-md border bg-popover shadow-md">
          {(resultados ?? []).length === 0 ? (
            <div className="p-2 text-xs text-muted-foreground">Nenhum cliente encontrado.</div>
          ) : (
            resultados!.map((c: any) => (
              <button
                key={c.id}
                type="button"
                className="w-full text-left px-2 py-1.5 text-sm hover:bg-accent"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect({ id: c.id, nome: c.nome });
                  setTermo("");
                  setOpen(false);
                }}
              >
                <div className="font-medium">{c.nome}</div>
                {c.cpf_cnpj && <div className="text-xs text-muted-foreground">{c.cpf_cnpj}</div>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function OrcamentoModal({ data, onClose }: { data: any; onClose: () => void }) {
  const fmtData = (d: Date) => d.toLocaleDateString("pt-BR");
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:bg-white print:p-0">
      <div className="bg-card text-card-foreground rounded-lg max-w-md w-full p-6 space-y-3 print:shadow-none print:rounded-none print:max-w-full">
        <div className="text-center space-y-2">
          <img src={logo.url} alt="Logo" className="h-16 mx-auto object-contain" />
          <div className="font-bold text-xl tracking-wide">ORÇAMENTO</div>
          <div className="text-xs text-muted-foreground">
            Emissão: {fmtData(data.emissao)} • Válido até {fmtData(data.validade)}
          </div>
          <div className="text-sm">
            <span className="text-muted-foreground">Cliente: </span>
            <span className="font-medium">{data.cliente ?? "Não informado"}</span>
          </div>
        </div>
        <div className="border-t border-b py-2 text-sm space-y-1">
          {data.itens.map((i: any) => (
            <div key={i.produto.id} className="flex justify-between">
              <span>
                {i.qty}x {i.produto.nome}
              </span>
              <span>{formatCurrency(i.produto.preco_venda * i.qty)}</span>
            </div>
          ))}
        </div>
        <div className="text-sm space-y-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatCurrency(data.subtotal)}</span>
          </div>
          {data.desconto > 0 && (
            <div className="flex justify-between">
              <span>Desconto</span>
              <span>- {formatCurrency(data.desconto)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-base">
            <span>Total</span>
            <span>{formatCurrency(data.total)}</span>
          </div>
        </div>
        <div className="text-[10px] text-center text-muted-foreground">
          Este documento não é um comprovante fiscal.
        </div>
        <div className="flex gap-2 print:hidden">
          <Button variant="outline" className="flex-1" onClick={() => window.print()}>
            <Printer className="h-4 w-4 mr-1" /> Imprimir
          </Button>
          <Button className="flex-1" onClick={onClose}>Fechar</Button>
        </div>
      </div>
    </div>
  );
}

function ReciboModal({ venda, onClose }: { venda: any; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:bg-white print:p-0">
      <div className="bg-card text-card-foreground rounded-lg max-w-sm w-full p-6 space-y-3 print:shadow-none print:rounded-none print:max-w-full">
        <div className="text-center">
          <div className="font-bold text-lg">Mundo das Essências</div>
          <div className="text-xs text-muted-foreground">
            Venda #{venda.numero} — {new Date(venda.data).toLocaleString("pt-BR")}
          </div>
        </div>
        <div className="border-t border-b py-2 text-sm space-y-1">
          {venda.itens.map((i: any) => (
            <div key={i.produto.id} className="flex justify-between">
              <span>
                {i.qty}x {i.produto.nome}
              </span>
              <span>{formatCurrency(i.produto.preco_venda * i.qty)}</span>
            </div>
          ))}
        </div>
        <div className="text-sm space-y-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatCurrency(venda.subtotal)}</span>
          </div>
          {venda.desconto > 0 && (
            <div className="flex justify-between">
              <span>Desconto</span>
              <span>- {formatCurrency(venda.desconto)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-base">
            <span>Total</span>
            <span>{formatCurrency(venda.total)}</span>
          </div>
          {venda.pagamentos.map((p: any, i: number) => (
            <div key={i} className="flex justify-between text-xs text-muted-foreground">
              <span>{formaPagamentoLabel[p.forma]}</span>
              <span>{formatCurrency(p.valor)}</span>
            </div>
          ))}
          {venda.troco > 0 && (
            <div className="flex justify-between">
              <span>Troco</span>
              <span>{formatCurrency(venda.troco)}</span>
            </div>
          )}
        </div>
        <div className="flex gap-2 print:hidden">
          <Button variant="outline" className="flex-1" onClick={() => window.print()}>
            <Printer className="h-4 w-4 mr-1" /> Imprimir
          </Button>
          <Button className="flex-1" onClick={onClose}>Fechar</Button>
        </div>
      </div>
    </div>
  );
}
