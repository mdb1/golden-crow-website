#!/usr/bin/env node
// Chequeo del blog de Corvo (#581): valida el contrato de cada post y lista las capturas que
// los posts referencian y todavía no están en `public/gc-fitness/blog/`.
//
//   npm run blog:check             → errores de contrato = exit 1; capturas pendientes = aviso
//   npm run blog:check -- --strict → también exit 1 si un post publicable tiene capturas pendientes
//
// Node ≥ 22.18 (type stripping nativo: importa los .ts del sitio sin compilar).
import { auditBlogContent } from '../src/blog/audit.ts';

const strict = process.argv.includes('--strict');
const audit = auditBlogContent();

console.log(`[blog] ${audit.posts.length} archivo(s) de post`);
for (const warning of audit.warnings) console.log(`  aviso  ${warning}`);
for (const error of audit.errors) console.log(`  ERROR  ${error}`);

if (audit.pending.length > 0) {
  console.log(`[blog] ${audit.pending.length} capturas pendientes:`);
  for (const { post, src } of audit.pending) console.log(`  ${post} → public${src}`);
} else {
  console.log('[blog] sin capturas pendientes');
}

if (audit.errors.length > 0) {
  console.error(`[blog] ${audit.errors.length} error(es) de contrato`);
  process.exit(1);
}
if (strict && audit.pending.length > 0) {
  console.error('[blog] --strict: hay capturas pendientes en posts publicables');
  process.exit(1);
}
