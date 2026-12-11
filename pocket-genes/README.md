npm run dev

## Blog de Corvo

Los posts van en `src/content/blog/<slug>.es.md` + `<slug>.en.md`, las imágenes en
`public/gc-fitness/blog/<slug>/`, y antes de pushear: `npm run blog:check -- --strict`.
Las capturas salen de `scripts/blog-shots.mjs <slug> <dir-raw>` (#582) sobre los PNG de
`gc-fitness/scripts/marketing-capture.sh`. Contrato completo, convención de slugs y la regla
«cada feature lleva su post» en el `README.md` raíz → "Blog de Corvo".
