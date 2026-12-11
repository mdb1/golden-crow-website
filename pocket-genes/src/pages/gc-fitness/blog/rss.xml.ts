// RSS del blog de Corvo (es) — golden-crow-website#581.
import type { APIContext } from 'astro';
import { blogRss } from '../../../blog/routes';

export function GET(context: APIContext) {
  return blogRss('es', context.site ?? 'https://goldencrowvs.com');
}
