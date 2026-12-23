# Crizztam Mídia — site institucional

Landing page da Crizztam Mídia: performance, CRM, automações de marketing, IA e desenvolvimento de aplicações para pequenas e médias empresas.

Site estático (HTML, CSS e JavaScript puros, sem build).

## Rodar localmente

```bash
python -m http.server 4180 --bind 127.0.0.1
```

Abra http://127.0.0.1:4180/

## Estrutura

- `index.html` — conteúdo e seções da página
- `styles.css` — estilos (identidade preto, branco e amarelo `#FBC43A`, liquid glass)
- `script.js` — animações, cards de serviço expansíveis, menu suspenso e envio do formulário
- `assets/` — logo, monograma e foto

## Formulário

O formulário monta uma mensagem e abre o WhatsApp (`wa.me/5527981786015`) com o texto pronto.
Antes de abrir o WhatsApp, o contato é guardado no banco do `czm-tracking`. Se o rastreamento estiver fora do ar, o WhatsApp abre do mesmo jeito.

## Status

No ar.

- **Principal (Vercel):** https://crizztam-midia.vercel.app (publica sozinho a cada push na `main`)
- **Cópia (GitHub Pages):** https://phcristovam.github.io/crizztam-midia-site/ (aponta o Google para a Vercel via canonical)

Ao comprar o domínio: adicionar na Vercel (Settings > Domains) e trocar `crizztam-midia.vercel.app` por ele em `index.html`, `sitemap.xml`, `robots.txt` e `llms.txt`.
