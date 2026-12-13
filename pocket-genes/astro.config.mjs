// astro.config.mjs
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { corvoBlog, sitemapFilter } from './src/blog/integration.mjs';

export default defineConfig({
  site: 'https://goldencrowvs.com',
  base: '/',
  output: 'static',
  i18n: {
    defaultLocale: 'es',
    locales: ['es', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  integrations: [
    // Blog de Corvo (#581): aviso de capturas pendientes al final del build.
    corvoBlog(),
    // sitemap-index.xml + sitemap-0.xml en la raíz; fuera los redirects noindex y los espejos
    // de un post que todavía no está en el otro idioma.
    sitemap({ filter: sitemapFilter() }),
  ],
});
