// RSS del blog de Corvo (en) — golden-crow-website#581.
import type { APIContext } from 'astro';
import { blogRss } from '../../../../blog/routes';

export function GET(context: APIContext) {
  return blogRss('en', context.site ?? 'https://goldencrowvs.com');
}
