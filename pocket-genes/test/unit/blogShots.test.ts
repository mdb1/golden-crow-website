// Pipeline de capturas del blog (#582): `scripts/blog-shots.mjs` contra un post y crudos de
// fixture en una carpeta temporal (no toca src/content ni public/ del sitio).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {
  collectBlogImages,
  planBlogShots,
  postsWithExerciseGifs,
  runBlogShots,
} from '../../scripts/blog-shots.mjs';

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-shots-'));
  const dir = path.join(root, 'blog');
  const raw = path.join(root, 'raw');
  const pub = path.join(root, 'public');
  fs.mkdirSync(dir);
  fs.mkdirSync(path.join(raw, 'modo-rapido'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'modo-rapido.es.md'),
    [
      '---',
      'title: Modo rápido',
      'showsExerciseGifs: true',
      'heroImage: /gc-fitness/blog/modo-rapido/01-inicio-ios-es.webp',
      '---',
      '## Uno',
      '![Inicio](/gc-fitness/blog/modo-rapido/01-inicio-ios-es.webp)',
      '![Panel](/gc-fitness/blog/modo-rapido/02-panel-web-es.webp)',
      '![Reloj](/gc-fitness/blog/modo-rapido/03-series-watch-es.webp)',
      '![Externa](/gc-fitness/screenshots/vieja.webp)',
      '',
    ].join('\n'),
  );
  fs.writeFileSync(
    path.join(dir, 'otro.en.md'),
    '---\ntitle: Other\n---\n## A\n![Web](/gc-fitness/blog/otro/01-home-web-en.webp)\n',
  );
  return { root, dir, raw, pub };
}

// PNG chico pero más ancho que el tope de su plataforma, para ver que achica.
const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 30, g: 120, b: 200 } } }).png().toBuffer();

test('collectBlogImages: una entrada por captura del contrato, con plataforma y post', () => {
  const { dir } = fixture();
  const images = collectBlogImages({ dir });
  assert.deepEqual(
    images.map((i) => [i.slug, i.name, i.platform, i.locale]),
    [
      ['modo-rapido', '01-inicio-ios-es', 'ios', 'es'],
      ['modo-rapido', '02-panel-web-es', 'web', 'es'],
      ['modo-rapido', '03-series-watch-es', 'watch', 'es'],
      ['otro', '01-home-web-en', 'web', 'en'],
    ],
    'el heroImage repetido no duplica y la imagen fuera de /gc-fitness/blog/ no entra',
  );
  assert.deepEqual(collectBlogImages({ dir, slug: 'otro' }).map((i) => i.name), ['01-home-web-en']);
  assert.deepEqual(postsWithExerciseGifs({ dir }), ['modo-rapido.es.md']);
});

test('runBlogShots convierte a webp con el ancho de su plataforma y cuenta los faltantes', async () => {
  const { dir, raw, pub } = fixture();
  fs.writeFileSync(path.join(raw, 'modo-rapido', '01-inicio-ios-es.png'), await png(1500, 60));
  fs.writeFileSync(path.join(raw, 'modo-rapido', '02-panel-web-es.jpg'), await sharp(await png(2000, 50)).jpeg().toBuffer());
  fs.writeFileSync(path.join(raw, 'modo-rapido', '03-series-watch-es.png'), await png(400, 480));

  const dry = await runBlogShots({ rawDir: raw, dir, publicDir: pub, dryRun: true, log: () => {} });
  assert.equal(dry.converted.length, 3);
  assert.equal(fs.existsSync(path.join(pub, 'gc-fitness')), false, '--dry-run no escribe');

  const result = await runBlogShots({ rawDir: raw, dir, publicDir: pub, log: () => {} });
  assert.deepEqual(result.missing, ['/gc-fitness/blog/otro/01-home-web-en.webp']);
  assert.deepEqual(result.byPlatform, {
    ios: { converted: 1, missing: 0 },
    web: { converted: 1, missing: 1 },
    watch: { converted: 1, missing: 0 },
  });

  const meta = async (rel: string) => sharp(path.join(pub, rel)).metadata();
  const phone = await meta('gc-fitness/blog/modo-rapido/01-inicio-ios-es.webp');
  assert.equal(phone.format, 'webp');
  assert.equal(phone.width, 1200, 'teléfono: tope 1200 px');
  assert.equal((await meta('gc-fitness/blog/modo-rapido/02-panel-web-es.webp')).width, 1600, 'web: tope 1600 px');
  assert.equal((await meta('gc-fitness/blog/modo-rapido/03-series-watch-es.webp')).width, 400, 'nunca agranda');

  const plan = planBlogShots({ rawDir: raw, dir, publicDir: pub });
  assert.equal(plan.filter((s) => s.exists).length, 3);
});
