## Mudança de cores: Azul e Branco

Vou atualizar o sistema de design em `src/styles.css` para usar uma paleta azul e branca como cores principais.

### Alterações

**`src/styles.css` — tema claro (`:root`)**
- `--background`: branco puro
- `--foreground`: azul bem escuro (quase preto-azulado)
- `--primary`: azul vibrante (ex: oklch(0.55 0.20 250) ~ #2563eb)
- `--primary-foreground`: branco
- `--secondary` / `--muted` / `--accent`: tons de azul muito claro (quase brancos com leve tingimento azul)
- `--border` / `--input`: azul claro suave
- `--ring`: azul primário
- Sidebar tokens alinhados ao mesmo esquema

**`src/styles.css` — tema escuro (`.dark`)**
- `--background`: azul bem escuro
- `--foreground`: branco
- `--primary`: azul claro luminoso
- demais tokens ajustados para manter contraste

**`src/routes/index.tsx`**
- Remover o `backgroundColor: "#fcfbf8"` inline (bege) para usar `bg-background` do tema, ficando coerente com branco.

### Observações
- Não vou mexer em funcionalidades, apenas tokens de cor + o fundo inline da home.
- O PDF anexado não foi usado como referência de marca específica; se quiser que eu extraia cores exatas do PDF (logo/identidade do "Mundo das Essências"), me avise antes de implementar.
