/**
 * @jest-environment jsdom
 */

// crm-contact-dialog.test.tsx — el botón «Contactar» del CRM de coaches (#584):
// abre «Qué hacer con este lead» con el canal recomendado, el mensaje en el idioma
// del lead, los links, copiar y «Marcar como contactado» (que registra sin navegar
// y refresca). Rótulos desde el catálogo EN (stub de next-intl).

import "@testing-library/jest-dom";

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";

import enMessages from "../../../../../messages/en.json";

const mockRefresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }));

const mockLogContact = jest.fn();
jest.mock("@/app/gc-fitness/admin/crm/actions", () => ({
  logContactInlineAction: (fd: FormData) => mockLogContact(fd),
}));

import { ContactLeadDialog, type ContactLeadDialogLead } from "../crm/_components/ContactLeadDialog";

const c = enMessages.crmAdmin.contact;

function lead(overrides: Partial<ContactLeadDialogLead> = {}): ContactLeadDialogLead {
  return {
    id: "lead-1",
    name: "Ana Pérez",
    brand: "Studio AP",
    clientsEstimate: 12,
    country: "Argentina",
    whatsapp: "+5491155555555",
    instagram: "ana.fit",
    email: "ana@fit.com",
    website: null,
    notes: "Coach de fuerza, 12 clientes online; encaja por el seguimiento por chat.",
    ...overrides,
  };
}

function openDialog(l: ContactLeadDialogLead = lead()) {
  render(<ContactLeadDialog lead={l} sender="manu@goldencrowvs.com" />);
  fireEvent.click(screen.getByTestId(`crm-contact-${l.id}`));
  return screen.getByTestId("crm-contact-dialog");
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLogContact.mockResolvedValue({ ok: true, status: "contactado" });
});

describe("ContactLeadDialog", () => {
  it("is a compact row button that opens the dialog", () => {
    render(<ContactLeadDialog lead={lead()} sender="manu@x.com" />);
    const trigger = screen.getByTestId("crm-contact-lead-1");
    expect(trigger).toHaveTextContent(c.button);
    expect(trigger).toHaveAttribute("aria-label", "Contact Ana Pérez");
    expect(screen.queryByTestId("crm-contact-dialog")).toBeNull();
    fireEvent.click(trigger);
    expect(screen.getByText(c.title)).toBeInTheDocument();
  });

  it("recommends WhatsApp with the Spanish message prefilled in wa.me, plus the lead note", () => {
    openDialog();
    expect(screen.getByTestId("crm-contact-via")).toHaveTextContent("Send a WhatsApp to +5491155555555");
    expect(screen.getByTestId("crm-contact-recommended")).toHaveTextContent(c.recommended);
    expect(screen.getByTestId("crm-contact-locale")).toHaveTextContent(c.localeEs);
    const message = screen.getByTestId("crm-contact-message") as HTMLTextAreaElement;
    expect(message.value).toContain("Hola Ana! Vi lo que hacés con Studio AP");
    expect(message.value).toContain("Soy Manu de Corvo");
    const open = screen.getByTestId("crm-contact-open");
    expect(open).toHaveTextContent(c.open.whatsapp);
    expect(new URL(open.getAttribute("href") as string).searchParams.get("text")).toBe(message.value);
    expect(screen.getByTestId("crm-contact-notes")).toHaveTextContent("Coach de fuerza");
    expect(screen.getByTestId("crm-contact-alternatives")).toHaveTextContent("Instagram");
  });

  it("the edited message is what the WhatsApp link sends", () => {
    openDialog();
    fireEvent.change(screen.getByTestId("crm-contact-message"), { target: { value: "Hola Ana! Te vi en el evento." } });
    const href = screen.getByTestId("crm-contact-open").getAttribute("href") as string;
    expect(new URL(href).searchParams.get("text")).toBe("Hola Ana! Te vi en el evento.");
  });

  it("switching to Instagram opens the profile and explains the DM can't be prefilled", () => {
    openDialog();
    fireEvent.click(screen.getByTestId("crm-contact-alt-instagram"));
    expect(screen.getByTestId("crm-contact-via")).toHaveTextContent("Send an Instagram DM to @ana.fit");
    expect(screen.getByText(c.instagramHint)).toBeInTheDocument();
    expect(screen.getByTestId("crm-contact-open")).toHaveAttribute("href", "https://www.instagram.com/ana.fit/");
    expect(screen.getByTestId("crm-contact-open")).toHaveTextContent(c.open.instagram);
  });

  it("an English-speaking lead with only an email gets the English mail with subject", () => {
    openDialog(lead({ whatsapp: null, instagram: null, country: "Estados Unidos", brand: null }));
    expect(screen.getByTestId("crm-contact-via")).toHaveTextContent("Send an email to ana@fit.com");
    expect(screen.getByTestId("crm-contact-locale")).toHaveTextContent("Message in English (country: Estados Unidos)");
    expect((screen.getByTestId("crm-contact-subject") as HTMLInputElement).value).toBe("Corvo for your clients");
    expect((screen.getByTestId("crm-contact-message") as HTMLTextAreaElement).value).toContain("Hi Ana,");
    const href = screen.getByTestId("crm-contact-open").getAttribute("href") as string;
    expect(href.startsWith("mailto:ana%40fit.com?subject=Corvo%20for%20your%20clients")).toBe(true);
    expect(screen.getByTestId("crm-contact-open")).toHaveTextContent(c.open.email);
  });

  it("copies the message to the clipboard", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    openDialog();
    await act(async () => {
      fireEvent.click(screen.getByTestId("crm-contact-copy"));
    });
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Hola Ana!"));
    expect(screen.getByTestId("crm-contact-copy")).toHaveTextContent(c.copied);
  });

  it("«Mark as contacted» logs the recommended channel without navigating, then refreshes", async () => {
    openDialog();
    fireEvent.click(screen.getByTestId("crm-contact-mark"));
    await waitFor(() => expect(screen.getByTestId("crm-contact-done")).toHaveTextContent(c.marked));
    const fd = mockLogContact.mock.calls[0][0] as FormData;
    expect(fd.get("id")).toBe("lead-1");
    expect(fd.get("channel")).toBe("whatsapp");
    expect(mockRefresh).toHaveBeenCalled();
  });

  it("shows the action's error and does not refresh", async () => {
    mockLogContact.mockResolvedValueOnce({ ok: false, error: "Lead no encontrado." });
    openDialog();
    fireEvent.click(screen.getByTestId("crm-contact-mark"));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Couldn't log it: Lead no encontrado."));
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("website only: says to find the contact there and lets you pick the channel you used", async () => {
    openDialog(lead({ whatsapp: null, instagram: null, email: null, website: "https://anafit.com" }));
    expect(screen.getByTestId("crm-contact-via")).toHaveTextContent("Website only: find their contact at https://anafit.com");
    expect(screen.getByTestId("crm-contact-open")).toHaveAttribute("href", "https://anafit.com");
    expect(screen.queryByTestId("crm-contact-mark")).toBeNull();
    fireEvent.click(screen.getByTestId("crm-contact-mark-email"));
    await waitFor(() => expect(mockLogContact).toHaveBeenCalled());
    expect((mockLogContact.mock.calls[0][0] as FormData).get("channel")).toBe("email");
  });

  it("no contact data at all: says so, still offers the message to copy", () => {
    openDialog(lead({ whatsapp: null, instagram: null, email: null, website: null, notes: "" }));
    expect(screen.getByTestId("crm-contact-none")).toHaveTextContent(c.none);
    expect(screen.queryByTestId("crm-contact-open")).toBeNull();
    expect(screen.queryByTestId("crm-contact-notes")).toBeNull();
    expect((screen.getByTestId("crm-contact-message") as HTMLTextAreaElement).value).toContain("Hola Ana!");
  });
});
