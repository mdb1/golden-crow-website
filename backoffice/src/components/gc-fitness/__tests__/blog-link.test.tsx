/**
 * @jest-environment jsdom
 */

// blog-link.test.tsx — golden-crow-website#587.
//
// Lo que no se ve hasta que está mal: la URL sale de `blogUrl` con el locale del coach (el
// stub de next-intl responde `en`), se abre en una pestaña nueva SIN pasarle `window.opener`
// al sitio, y el texto es el del catálogo y no la clave.

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { BlogLink, CoachGuidesLink } from "../blog-link";

describe("BlogLink", () => {
  it("linkea el post del slug en el idioma del coach, en una pestaña nueva", () => {
    render(<BlogLink slug="coaches-habitos" />);
    const link = screen.getByTestId("blog-link");
    expect(link).toHaveAttribute(
      "href",
      "https://goldencrowvs.com/en/gc-fitness/blog/coaches-habitos/",
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link).toHaveAttribute("data-blog-slug", "coaches-habitos");
    expect(link).toHaveTextContent("Guide");
  });

  it("puede decir «¿Cómo funciona?» en vez de «Guía»", () => {
    render(<BlogLink slug="coaches-chat" label="howItWorks" />);
    expect(screen.getByTestId("blog-link")).toHaveTextContent("How does it work?");
  });

  it("la variante pill es un botón outline (misma fila que los CTA secundarios)", () => {
    render(<BlogLink slug="coaches-seguimiento" variant="pill" />);
    expect(screen.getByTestId("blog-link").className).toContain("rounded-full");
  });
});

describe("CoachGuidesLink", () => {
  it("va al índice del blog con el chip de coaches presionado", () => {
    render(<CoachGuidesLink />);
    const link = screen.getByTestId("blog-link");
    expect(link).toHaveAttribute("href", "https://goldencrowvs.com/en/gc-fitness/blog/#coaches");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveTextContent("Coach guides");
  });
});
