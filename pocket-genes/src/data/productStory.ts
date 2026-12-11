// Forma de una "story page" de producto — la maqueta que estrenó Pocket Genes
// y que ahora también usa Corvo (ver `ProductStoryPage.astro`).
//
// Los tipos viven acá y no en `pocketGenesStory.ts` para que agregar un
// producto no dependa del copy de otro.

/** Paleta de la story page. Todo opcional: sin nada, sale la de Pocket Genes. */
export interface StoryPalette {
  accent?: string;
  accentAlt?: string;
  /** Acento claro sobre el hero oscuro (el eyebrow). */
  accentSoft?: string;
  navActiveBg?: string;
  navActiveInk?: string;
  heroOverlay?: string;
  heroOverlayNarrow?: string;
  /** `background-position` del hero, por si la imagen tiene texto propio. */
  heroPosition?: string;
}

export interface StoryNavItem {
  label: string;
  path: string;
  slug?: string;
}

export interface StoryStat {
  value: string;
  label: string;
}

export interface StoryCard {
  title: string;
  body: string;
  /** Etiqueta chica arriba del título («Nuevo», «Próximamente»…). Opcional. */
  badge?: string;
}

/** Una captura de la app dentro de una tira de pantallas (`StorySection.gallery`). */
export interface StoryShot {
  src: string;
  alt: string;
  /** Leyenda corta debajo del teléfono («Hoy», «Clientes»…). */
  caption: string;
  /** Tamaño intrínseco del archivo, para reservar el lugar y no saltar al cargar. */
  width: number;
  height: number;
}

export interface StorySection {
  id?: string;
  /** Etiqueta junto al eyebrow de la sección («Llega en 1.8»). Opcional. */
  badge?: string;
  eyebrow: string;
  title: string;
  body: string;
  items: StoryCard[];
  image?: string;
  imageAlt?: string;
  /**
   * Sin imagen, la sección igual reserva la columna derecha. `wide` la saca y
   * deja que la copia (y su grilla de tarjetas) ocupe todo el ancho.
   */
  wide?: boolean;
  /** Tarjetas en 2 columnas junto a la imagen (para listas de 6 ítems). */
  twoColumns?: boolean;
  /**
   * Tira de capturas de la app debajo de la copia, a todo el ancho. Pensada para
   * secciones `wide`: muestra un recorrido (varias pantallas) en vez de una sola.
   */
  gallery?: StoryShot[];
  /** Un link al pie de la copia de la sección («Ver precios →»). Opcional. */
  link?: StoryLink;
}

export interface StoryLink {
  label: string;
  href: string;
}

/** Un importe de ejemplo del bloque de precios («10 clientes» → «USD 20»). */
export interface StoryPriceExample {
  label: string;
  amount: string;
}

/**
 * Bloque de precios de una story page (Corvo para coaches, #583): la regla en una
 * frase, tres importes de ejemplo y un botón a la página de precios. Se dibuja entre
 * la sección de datos y el CTA final.
 */
export interface StoryPricing {
  id?: string;
  eyebrow: string;
  title: string;
  body: string;
  examples: StoryPriceExample[];
  note?: string;
  actionLabel: string;
  actionHref: string;
}

export interface ProductStoryPageData {
  title: string;
  navLabel: string;
  eyebrow: string;
  heroTitle: string;
  heroLead: string;
  heroImage: string;
  heroImageAlt: string;
  primaryActionLabel: string;
  primaryActionHref: string;
  secondaryActionLabel: string;
  secondaryActionHref: string;
  introEyebrow: string;
  introTitle: string;
  introBody: string[];
  stats: StoryStat[];
  pillarsTitle: string;
  pillarsSubtitle: string;
  pillars: StoryCard[];
  sections: StorySection[];
  ethicsTitle: string;
  ethicsBody: string;
  ethicsItems: string[];
  pricing?: StoryPricing;
  /** `id` del CTA final, para poder linkearlo desde otras páginas (`/coaches/#contacto`). */
  ctaId?: string;
  ctaTitle: string;
  ctaBody: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel: string;
  ctaSecondaryHref: string;
}
