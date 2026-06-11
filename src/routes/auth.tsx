import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { bootstrapAdmin } from "@/lib/bootstrap.functions";
import { useServerFn } from "@tanstack/react-start";
import logoAsset from "@/assets/logo.jpeg.asset.json";

export const Route = createFileRoute("/auth")({
  ssr: false,
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const bootstrap = useServerFn(bootstrapAdmin);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    navigate({ to: "/dashboard", replace: true });
  }

  async function handleBootstrap() {
    setBootstrapping(true);
    try {
      const res = await bootstrap({
        data: {
          email: "mundodasessencias0@gmail.com",
          password: "123456",
          nome: "Administrador",
        },
      });
      if (res.ok) {
        toast.success(
          "Administrador criado: mundodasessencias0@gmail.com / 123456",
        );
        setEmail("mundodasessencias0@gmail.com");
        setPassword("123456");
      } else {
        toast.info(res.message);
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Erro ao provisionar admin");
    } finally {
      setBootstrapping(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md p-6 space-y-4">
        <div className="text-center space-y-1">
          <img
            src={logoAsset.url}
            alt="Mundo das Essências"
            className="mx-auto h-28 w-28 object-contain"
          />
          <h1 className="text-2xl font-bold text-primary">Mundo das Essências</h1>
          <p className="text-sm text-muted-foreground">Acesse o sistema</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Senha</Label>
            <Input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Entrando..." : "Entrar"}
          </Button>
        </form>
        <div className="border-t pt-4 text-center text-xs text-muted-foreground">
          Primeiro acesso?{" "}
          <button
            type="button"
            onClick={handleBootstrap}
            disabled={bootstrapping}
            className="text-primary underline disabled:opacity-50"
          >
            Provisionar administrador inicial
          </button>
        </div>
      </Card>
    </div>
  );
}
