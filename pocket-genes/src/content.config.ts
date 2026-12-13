import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { blogSchema } from './blog/schema';

// Blog de Corvo (#581): un `.md` por post y por idioma, `<slug>.es.md` + `<slug>.en.md`.
// El id de cada entrada es el nombre sin extensión (`empezar-con-corvo.es`), y de ahí salen
// slug e idioma (`parseBlogId` en `src/blog/lib.ts`).
const blog = defineCollection({
  loader: glob({
    pattern: '*.{md,mdx}',
    base: './src/content/blog',
    generateId: ({ entry }) => entry.replace(/\.mdx?$/, ''),
  }),
  schema: blogSchema,
});

export const collections = { blog };
