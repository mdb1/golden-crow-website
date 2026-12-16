// #661 — `body` no puede ser un contenedor de scroll: con `overflow-x: hidden` en html Y en body,
// el body deja de propagar su overflow al viewport y pasa a recortar por su cuenta; adentro de un
// contenedor así todo `position: sticky` deja de pegarse (barras de secciones de precios, producto,
// partners, discover, solutions, trust center y la barra lateral del blog). `clip` recorta igual
// sin crear contenedor de scroll. Este test lee la hoja real que sirve dist/ para cada página.
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIST, pages, loadPage, internalPathname } from '../support/dist.mjs';

function cssOf(page) {
  const { root } = loadPage(page);
  return root
    .querySelectorAll('link[rel="stylesheet"]')
    .map((link) => internalPathname(link.getAttribute('href'), page))
    .filter(Boolean)
    .map((href) => fs.readFileSync(path.join(DIST, href), 'utf8'))
    .concat(root.querySelectorAll('style').map((node) => node.innerHTML))
    .join('\n');
}

/** Every `body { … }` declaration block (plain `body` selector, not `body.x` / `body:has(…)`). */
function bodyBlocks(css) {
  return [...css.matchAll(/(?:^|[}\s,])body\s*\{([^}]*)\}/g)].map((m) => m[1]);
}

/** The pages built on BaseLayout whose section bar is `position: sticky` (#661). The Pocket Genes
 *  pages (partners, discover, solutions, trust center) sit on PocketGenesPublicLayout, which never
 *  touched `body`'s overflow, so only the test above applies to them. */
const BASE_LAYOUT_STICKY_PAGES = pages.filter((page) =>
  /^(en\/)?gc-fitness\/(precios\/|pricing\/)?index\.html$/.test(page)
);

test('the BaseLayout sticky pages are built', () => {
  assert.ok(BASE_LAYOUT_STICKY_PAGES.length === 4, `expected the product and pricing pages in both locales, got ${BASE_LAYOUT_STICKY_PAGES.length}`);
});

test('no page gives `body` an overflow-x of hidden/auto/scroll (it would kill every position: sticky)', () => {
  for (const page of pages) {
    const blocks = bodyBlocks(cssOf(page));
    for (const block of blocks) {
      const m = block.match(/overflow(?:-x)?\s*:\s*([a-z]+)/g) ?? [];
      for (const decl of m) {
        assert.doesNotMatch(decl, /:\s*(hidden|auto|scroll)$/, `${page}: body { ${decl} } makes body a scroll container`);
      }
    }
  }
});

test('the base layout clips the body horizontally with `clip`, not `hidden`', () => {
  for (const page of BASE_LAYOUT_STICKY_PAGES) {
    const blocks = bodyBlocks(cssOf(page));
    assert.ok(blocks.some((b) => /overflow-x\s*:\s*clip/.test(b)), `${page}: body lacks overflow-x: clip`);
  }
});
