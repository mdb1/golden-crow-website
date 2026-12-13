"use client";

// blog-link.tsx — golden-crow-website#587: el link «Guía» que lleva de una pantalla del
// portal a su post en el blog público de Corvo (https://goldencrowvs.com/gc-fitness/blog/).
//
// Un solo componente para que todas las pantallas lo pinten igual: texto corto + ícono de
// «abre afuera», en el idioma del coach (`useLocale()` → `blogUrl`), en una pestaña nueva
// (el coach no pierde lo que estaba haciendo). El slug es un `BlogSlug` cerrado: un typo
// no compila. Dónde va cada uno está en `lib/gc-fitness/blog-links.ts`.
//
// Dos formas:
//   - `inline` (default) — texto chico y apagado, para subtítulos, estados vacíos y filas de
//     acciones donde ya hay botones de verdad; no compite con el CTA.
//   - `pill`             — botón outline redondeado, igual a los botones secundarios de los
//     PageHeader (p. ej. «Chat» en la ficha del cliente).
//
// Las strings viven en `messages/{es,en}.json` → `blog.*`. Las claves van literales a
// propósito (las revisa i18n-literal-keys.test.ts).

import { BookOpen, ExternalLink } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { blogIndexUrl, blogUrl, type BlogSlug } from "@/lib/gc-fitness/blog-links";

type BlogLinkLabel = "guide" | "howItWorks";

export function BlogLink({
  slug,
  label = "guide",
  variant = "inline",
  className,
}: {
  slug: BlogSlug;
  /** «Guía» (default) o «¿Cómo funciona?». */
  label?: BlogLinkLabel;
  variant?: "inline" | "pill";
  className?: string;
}) {
  const t = useTranslations("blog");
  const locale = useLocale();
  const text = label === "howItWorks" ? t("howItWorks") : t("guide");
  return (
    <ExternalBlogAnchor
      href={blogUrl(slug, locale)}
      title={t("opensBlog")}
      className={className}
      variant={variant}
      data-blog-slug={slug}
    >
      <BookOpen className="size-3.5 shrink-0" aria-hidden />
      <span>{text}</span>
      <ExternalLink className="size-3 shrink-0 opacity-70" aria-hidden />
      <span className="sr-only"> — {t("opensBlog")}</span>
    </ExternalBlogAnchor>
  );
}

/**
 * «Guías para coaches» → el índice del blog filtrado por la audiencia coaches. Lo usan el
 * menú del shell y la paleta ⌘K; expuesto aparte para que la wiki pública (sin shell) lo
 * pueda poner como tarjeta.
 */
export function CoachGuidesLink({
  variant = "inline",
  className,
}: {
  variant?: "inline" | "pill";
  className?: string;
}) {
  const t = useTranslations("blog");
  const locale = useLocale();
  return (
    <ExternalBlogAnchor
      href={blogIndexUrl(locale, "coaches")}
      title={t("opensBlog")}
      className={className}
      variant={variant}
    >
      <BookOpen className="size-3.5 shrink-0" aria-hidden />
      <span>{t("coachGuides")}</span>
      <ExternalLink className="size-3 shrink-0 opacity-70" aria-hidden />
      <span className="sr-only"> — {t("opensBlog")}</span>
    </ExternalBlogAnchor>
  );
}

function ExternalBlogAnchor({
  href,
  title,
  variant,
  className,
  children,
  ...rest
}: {
  href: string;
  title: string;
  variant: "inline" | "pill";
  className?: string;
  children: React.ReactNode;
  "data-blog-slug"?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      data-testid="blog-link"
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        variant === "pill"
          ? "min-h-9 rounded-full border border-border bg-background px-3.5 text-foreground shadow-xs hover:bg-muted"
          : "text-muted-foreground underline-offset-4 hover:text-foreground hover:underline",
        className,
      )}
      {...rest}
    >
      {children}
    </a>
  );
}
