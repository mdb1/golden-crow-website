## Qué cambia

<!-- Issue: #NNN. Una o dos líneas: qué ve distinto el usuario, el coach o el operador. -->

## Checklist

- [ ] **Tests verdes** de la superficie tocada: backoffice `npm run build` (jest + smoke, como Vercel) y `npm run check:deploy-skew` si el PR toca un archivo `"use server"` o dependencias; SDK `npm run build`; sitio `npm run build` en `pocket-genes/`.
- [ ] **Capturas en el PR** si hay UI (portal o sitio).
- [ ] **Post del blog actualizado** (es+en, capturas reales, `npm run blog:check -- --strict` verde): `https://goldencrowvs.com/gc-fitness/blog/<slug>/` / **no aplica porque…**
- [ ] **Link al post desde el portal** (`lib/gc-fitness/blog-links.ts`) / **no aplica** (la pantalla no tiene post).
- [ ] **Link «Más información» en las dos apps** (issue en gc-fitness referenciado) / **no aplica**.
