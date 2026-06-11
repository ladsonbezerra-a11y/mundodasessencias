import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import {
  LayoutDashboard,
  Package,
  AlertTriangle,
  ShoppingCart,
  Wallet,
  Users,
  Truck,
  Tags,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile, useRole } from "@/lib/use-auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import logoAsset from "@/assets/logo.jpeg.asset.json";

type NavItem = { to: string; label: string; icon: any; adminOnly?: boolean };

const items: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/pdv", label: "PDV — Vendas", icon: ShoppingCart },
  { to: "/caixa", label: "Caixa", icon: Wallet },
  { to: "/produtos", label: "Produtos", icon: Package },
  { to: "/faltas", label: "Lista de Faltas", icon: AlertTriangle },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/fornecedores", label: "Fornecedores", icon: Truck, adminOnly: true },
  { to: "/categorias", label: "Categorias", icon: Tags, adminOnly: true },
  { to: "/usuarios", label: "Usuários", icon: UserCog, adminOnly: true },
  { to: "/configuracoes", label: "Configurações", icon: Settings, adminOnly: true },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: profile } = useProfile();
  const { data: role } = useRole();
  const [open, setOpen] = useState(false);

  const filtered = items.filter((i) => !i.adminOnly || role === "admin");

  async function handleLogout() {
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex w-64 flex-col border-r bg-sidebar text-sidebar-foreground">
        <SidebarContent items={filtered} pathname={pathname} />
      </aside>

      {/* Sidebar Mobile (drawer) */}
      {open && (
        <div className="md:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 bg-sidebar text-sidebar-foreground flex flex-col">
            <SidebarContent
              items={filtered}
              pathname={pathname}
              onItemClick={() => setOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b bg-card flex items-center justify-between px-4 gap-2">
          <button
            className="md:hidden p-2 rounded hover:bg-accent"
            onClick={() => setOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-medium">{profile?.nome ?? "—"}</div>
              <div className="text-xs text-muted-foreground capitalize">{role ?? ""}</div>
            </div>
            <Button variant="ghost" size="icon" onClick={handleLogout} title="Sair">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}

function SidebarContent({
  items,
  pathname,
  onItemClick,
}: {
  items: NavItem[];
  pathname: string;
  onItemClick?: () => void;
}) {
  return (
    <>
      <div className="h-14 border-b flex items-center justify-between px-4">
        <div className="flex items-center gap-2 min-w-0">
          <img src={logoAsset.url} alt="Logo" className="h-9 w-9 object-contain shrink-0" />
          <div className="font-bold text-primary truncate">Mundo das Essências</div>
        </div>
        {onItemClick && (
          <button onClick={onItemClick} className="md:hidden">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <nav className="flex-1 overflow-y-auto p-2 space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.to || pathname.startsWith(item.to + "/");
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onItemClick}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium"
                  : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
