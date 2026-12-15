// Textos de la interfaz del blog (no del contenido) en los dos idiomas.
import type { BlogAudience, BlogLocale } from './schema.ts';

export interface BlogCopy {
  blog: string;
  indexTitle: string;
  indexDescription: string;
  heroEyebrow: string;
  heroTitle: string;
  heroLead: string;
  all: string;
  audiences: Record<BlogAudience, string>;
  audienceLead: Record<BlogAudience, string>;
  filterByAudience: string;
  filterByTag: string;
  /** Placeholder del buscador de temas de la barra lateral. */
  searchTags: string;
  /** Summary del desplegable con los temas que no entran en la lista corta. */
  moreTags: (n: number) => string;
  noTagMatch: string;
  tagTitle: (tag: string) => string;
  tagDescription: (tag: string) => string;
  empty: string;
  emptyTag: string;
  readMore: string;
  byline: string;
  publishedOn: string;
  updatedOn: string;
  toc: string;
  faq: string;
  related: string;
  readAlso: string;
  backToBlog: string;
  home: string;
  draft: string;
  fallbackNote: string;
  fallbackLink: string;
  cta: {
    appsTitle: string;
    appsBody: string;
    appStoreAlt: string;
    playStoreAlt: string;
    coachesTitle: string;
    coachesBody: string;
    talk: string;
    pricing: string;
  };
  wgerCredit: string;
  teaserEyebrow: string;
  teaserTitle: string;
  teaserCoachesTitle: string;
  teaserMore: string;
  rssTitle: string;
  rssDescription: string;
  rss: string;
}

export const AUDIENCE_ORDER: BlogAudience[] = ['usuarios', 'coaches', 'guias'];

export const BLOG_COPY: Record<BlogLocale, BlogCopy> = {
  es: {
    blog: 'Blog',
    indexTitle: 'Blog de Corvo — Guías, novedades y consejos de entrenamiento',
    indexDescription:
      'Guías de uso de Corvo para usuarios y coaches, novedades de cada versión y consejos de entrenamiento con base en evidencia.',
    heroEyebrow: 'Blog de Corvo',
    heroTitle: 'Guías y novedades',
    heroLead:
      'Cómo sacarle el jugo a cada función de Corvo, qué cambió en cada versión y lo que dice la evidencia sobre entrenar mejor.',
    all: 'Todo',
    audiences: { usuarios: 'Usuarios', coaches: 'Coaches', guias: 'Guías' },
    audienceLead: {
      usuarios: 'Para quien entrena con la app',
      coaches: 'Para quien entrena a otros',
      guias: 'Entrenamiento con evidencia',
    },
    filterByAudience: 'Filtrar por audiencia',
    filterByTag: 'Temas',
    searchTags: 'Buscar tema',
    moreTags: (n) => `Ver ${n} temas más`,
    noTagMatch: 'Ningún tema coincide.',
    tagTitle: (tag) => `Blog de Corvo — ${tag}`,
    tagDescription: (tag) => `Todas las guías y novedades de Corvo sobre ${tag}.`,
    empty: 'Todavía no hay posts publicados. Muy pronto.',
    emptyTag: 'No hay posts con este tema todavía.',
    readMore: 'Leer',
    byline: 'Equipo Corvo',
    publishedOn: 'Publicado el',
    updatedOn: 'Actualizado el',
    toc: 'En este artículo',
    faq: 'Preguntas frecuentes',
    related: 'Seguir leyendo',
    readAlso: 'Posts relacionados',
    backToBlog: 'Volver al blog',
    home: 'Corvo',
    draft: 'Borrador',
    fallbackNote: 'Este artículo todavía no está traducido: se muestra la versión en inglés.',
    fallbackLink: 'Disponible en inglés',
    cta: {
      appsTitle: 'Probá Corvo',
      appsBody: 'Gratis en la App Store y en Google Play. Entrená con tu coach o por tu cuenta.',
      appStoreAlt: 'Descargar en la App Store',
      playStoreAlt: 'Disponible en Google Play',
      coachesTitle: '¿Entrenás a otras personas?',
      coachesBody:
        'Corvo tiene un panel para coaches: rutinas, hábitos, nutrición y seguimiento de cada cliente en un solo lugar.',
      talk: 'Hablemos',
      pricing: 'Ver precios',
    },
    wgerCredit:
      'Las animaciones de ejercicios que aparecen en las capturas provienen de <a href="https://wger.de" rel="noopener noreferrer" target="_blank">wger</a> y se usan bajo licencia <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license noopener noreferrer" target="_blank">CC BY-SA</a>.',
    teaserEyebrow: 'Guías y novedades',
    teaserTitle: 'Lo último en el blog de Corvo',
    teaserCoachesTitle: 'Guías para coaches',
    teaserMore: 'Ver todo el blog',
    rssTitle: 'Blog de Corvo',
    rssDescription: 'Guías, novedades y consejos de entrenamiento de Corvo.',
    rss: 'RSS',
  },
  en: {
    blog: 'Blog',
    indexTitle: 'Corvo Blog — Guides, updates and training advice',
    indexDescription:
      'How-to guides for Corvo users and coaches, what changed in each release, and evidence-based training advice.',
    heroEyebrow: 'Corvo Blog',
    heroTitle: 'Guides and updates',
    heroLead:
      'How to get the most out of every Corvo feature, what changed in each release, and what the evidence says about training better.',
    all: 'All',
    audiences: { usuarios: 'Users', coaches: 'Coaches', guias: 'Guides' },
    audienceLead: {
      usuarios: 'For people who train with the app',
      coaches: 'For people who train others',
      guias: 'Evidence-based training',
    },
    filterByAudience: 'Filter by audience',
    filterByTag: 'Topics',
    searchTags: 'Search topics',
    moreTags: (n) => `Show ${n} more topics`,
    noTagMatch: 'No topic matches.',
    tagTitle: (tag) => `Corvo Blog — ${tag}`,
    tagDescription: (tag) => `Every Corvo guide and update about ${tag}.`,
    empty: 'No posts published yet. Coming very soon.',
    emptyTag: 'No posts with this topic yet.',
    readMore: 'Read',
    byline: 'Corvo Team',
    publishedOn: 'Published on',
    updatedOn: 'Updated on',
    toc: 'In this article',
    faq: 'Frequently asked questions',
    related: 'Keep reading',
    readAlso: 'Related posts',
    backToBlog: 'Back to the blog',
    home: 'Corvo',
    draft: 'Draft',
    fallbackNote: 'This article is not translated yet: showing the Spanish version.',
    fallbackLink: 'Disponible en español',
    cta: {
      appsTitle: 'Try Corvo',
      appsBody: 'Free on the App Store and Google Play. Train with your coach or on your own.',
      appStoreAlt: 'Download on the App Store',
      playStoreAlt: 'Get it on Google Play',
      coachesTitle: 'Do you train other people?',
      coachesBody:
        'Corvo has a coach dashboard: routines, habits, nutrition and every client’s progress in one place.',
      talk: 'Let’s talk',
      pricing: 'See pricing',
    },
    wgerCredit:
      'The exercise animations shown in the screenshots come from <a href="https://wger.de" rel="noopener noreferrer" target="_blank">wger</a> and are used under the <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license noopener noreferrer" target="_blank">CC BY-SA</a> license.',
    teaserEyebrow: 'Guides and updates',
    teaserTitle: 'Latest from the Corvo blog',
    teaserCoachesTitle: 'Guides for coaches',
    teaserMore: 'See the whole blog',
    rssTitle: 'Corvo Blog',
    rssDescription: 'Corvo guides, updates and training advice.',
    rss: 'RSS',
  },
};

/** Links de la CTA de coaches. `/gc-fitness/precios` lo construye #583 en paralelo: sólo linkeamos. */
export const COACH_CTA_LINKS: Record<BlogLocale, { talk: string; pricing: string }> = {
  es: { talk: '/gc-fitness/coaches/#contacto', pricing: '/gc-fitness/precios/' },
  en: { talk: '/en/gc-fitness/coaches/#contacto', pricing: '/en/gc-fitness/pricing/' },
};

export function formatBlogDate(date: Date, lang: BlogLocale): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-AR' : 'en-US', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(date);
}
