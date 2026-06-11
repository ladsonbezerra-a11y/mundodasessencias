import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
export const Route = createFileRoute("/_authenticated/produtos")({
  component: () => (
    <Card className="p-6">
      <h1 className="text-2xl font-bold mb-2">Produtos / Estoque</h1>
      <p className="text-muted-foreground">Em construção — próxima entrega.</p>
    </Card>
  ),
});
