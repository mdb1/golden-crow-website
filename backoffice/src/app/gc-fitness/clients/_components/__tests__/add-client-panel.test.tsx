/**
 * @jest-environment jsdom
 */

// add-client-panel.test.tsx — #650: el cupo de clientes en la cabecera del roster.
// Pinned: «X of Y clients» siempre visible; con lugar, el botón abre el formulario;
// en el tope, el botón queda deshabilitado, no se puede abrir el formulario y un
// aviso explica el cupo con el link al formulario «Quiero Corvo» de precios.
// El rechazo de verdad está en `provisionClient` (`cap-reached`); esto es el aviso.

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }) }));
jest.mock("@/lib/gc-fitness/user-actions", () => ({ provisionClient: jest.fn() }));

import { AddClientPanel } from "../AddClientPanel";

const URL_ES = "https://goldencrowvs.com/gc-fitness/precios/#quiero-corvo";

describe("AddClientPanel — client cap", () => {
  it("shows used of max and opens the form while there is room", () => {
    render(<AddClientPanel title="Clients" subtitle="2 active" cap={{ used: 2, max: 3, atCap: false, contactUrl: URL_ES }} />);
    expect(screen.getByTestId("roster-cap")).toHaveTextContent("2 of 3 clients");
    expect(screen.queryByTestId("roster-cap-notice")).toBeNull();
    const button = screen.getByTestId("roster-add-client");
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("at the cap: the button is disabled and the notice links to the pricing form", () => {
    render(<AddClientPanel title="Clients" subtitle="3 active" cap={{ used: 3, max: 3, atCap: true, contactUrl: URL_ES }} />);
    expect(screen.getByTestId("roster-cap")).toHaveTextContent("3 of 3 clients");
    const button = screen.getByTestId("roster-add-client");
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(screen.queryByLabelText("Email")).toBeNull();
    const notice = screen.getByTestId("roster-cap-notice");
    expect(notice).toHaveTextContent("You've reached your cap of 3 clients. To raise it, write to us.");
    expect(screen.getByTestId("roster-cap-contact")).toHaveAttribute("href", URL_ES);
  });

  it("without a readable count: no pill and the button stays enabled (the server still enforces)", () => {
    render(<AddClientPanel title="Clients" subtitle="3 active" cap={null} />);
    expect(screen.queryByTestId("roster-cap")).toBeNull();
    expect(screen.getByTestId("roster-add-client")).toBeEnabled();
  });
});
