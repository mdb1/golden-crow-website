// coach-crm-csv.test.ts — parser RFC 4180 + alias de encabezados + exportación (#584).

import {
  buildCoachCrmCsv,
  COACH_CRM_CSV_COLUMNS,
  coachCrmCsvTemplate,
  detectDelimiter,
  parseCoachCrmCsv,
  parseCoachCrmSource,
  parseCoachCrmStatus,
  parseCsvCivilDate,
  parseCsvRecords,
} from "@/lib/gc-fitness/coach-crm-csv";
import type { CoachCrmLead } from "@/lib/gc-fitness/coach-crm-model";

describe("parseCsvRecords", () => {
  it("handles quotes, escaped quotes, newlines inside quotes, CRLF and a BOM", () => {
    const text = '﻿a,b\r\n"x, y","say ""hi""\nthere"\r\n\r\nlast,\n';
    expect(parseCsvRecords(text)).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"\nthere'],
      [""],
      ["last", ""],
    ]);
  });

  it("supports ; as delimiter and detects it from the header", () => {
    const text = "name;city\nAna;Córdoba";
    expect(detectDelimiter(text)).toBe(";");
    expect(parseCsvRecords(text, ";")).toEqual([["name", "city"], ["Ana", "Córdoba"]]);
    expect(detectDelimiter("name,city;zip\n")).toBe(",");
  });
});

describe("enum + date aliases", () => {
  it("maps es/en aliases to the enums", () => {
    expect(parseCoachCrmSource("IG")).toBe("instagram");
    expect(parseCoachCrmSource("Referral")).toBe("referido");
    expect(parseCoachCrmSource("")).toBeNull();
    expect(parseCoachCrmSource("tiktok")).toBeNull();
    expect(parseCoachCrmStatus("Respondió")).toBe("respondio");
    expect(parseCoachCrmStatus("no reply")).toBe("sin_respuesta");
    expect(parseCoachCrmStatus("Not a fit")).toBe("no_encaja");
    expect(parseCoachCrmStatus("x")).toBeNull();
  });

  it("accepts ISO and DD/MM/YYYY dates", () => {
    expect(parseCsvCivilDate("2026-1-5")).toBe("2026-01-05");
    expect(parseCsvCivilDate("20/12/2026")).toBe("2026-12-20");
    expect(parseCsvCivilDate("20-12-2026")).toBe("2026-12-20");
    expect(parseCsvCivilDate("dec 20")).toBe("");
  });
});

describe("parseCoachCrmCsv", () => {
  it("maps Spanish headers, ignores unknown ones and keeps the line numbers", () => {
    const text = [
      "Nombre,Gimnasio,Ciudad,Instagram,Teléfono,Correo,Alumnos,Fuente,Estado,Responsable,Próximo seguimiento,Notas,Color",
      "Ana Pérez,Studio AP,Córdoba,@anaperez.fit,+54 9 351 555 5555,ana@example.com,12,IG,contactado,admin@x.com,20/12/2026,\"Entrena, en el parque\",rojo",
      ",,,,,,,,,,,,",
      "Sin nombre fila,,,,,,,,,,,,",
      ",Marca sin nombre,,,,,,,,,,,",
    ].join("\n");
    const parsed = parseCoachCrmCsv(text);
    expect(parsed.unknownHeaders).toEqual(["Color"]);
    expect(parsed.recognized).toEqual([
      "name",
      "brand",
      "city",
      "instagram",
      "whatsapp",
      "email",
      "clients_estimate",
      "source",
      "status",
      "owner",
      "next_follow_up",
      "notes",
    ]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toEqual({
      line: 2,
      name: "Ana Pérez",
      brand: "Studio AP",
      city: "Córdoba",
      country: "",
      instagram: "@anaperez.fit",
      whatsapp: "+54 9 351 555 5555",
      email: "ana@example.com",
      website: "",
      clientsEstimate: "12",
      source: "instagram",
      status: "contactado",
      owner: "admin@x.com",
      nextFollowUpOn: "2026-12-20",
      notes: "Entrena, en el parque",
    });
    expect(parsed.rows[1].name).toBe("Sin nombre fila");
    // La fila con marca pero sin nombre se reporta y se omite (la vacía del todo ni se cuenta).
    expect(parsed.errors).toEqual(["Línea 5: sin nombre, se omite."]);
  });

  it("refuses a file without a name column, and an empty file", () => {
    expect(parseCoachCrmCsv("city,email\nCórdoba,a@b.co").errors).toEqual(["Falta la columna `name` (nombre)."]);
    expect(parseCoachCrmCsv("").errors).toEqual(["El CSV está vacío."]);
  });

  it("round-trips its own template and export", () => {
    const template = parseCoachCrmCsv(coachCrmCsvTemplate());
    expect(template.recognized).toEqual([...COACH_CRM_CSV_COLUMNS]);
    expect(template.rows[0]).toMatchObject({ name: "Ana Pérez", source: "instagram", status: "nuevo", nextFollowUpOn: "2026-01-15" });

    const leads: CoachCrmLead[] = [
      {
        id: "1",
        name: "=Ana",
        brand: 'Studio "AP"',
        city: "Córdoba",
        country: "Argentina",
        instagram: "anaperez.fit",
        whatsapp: "+5493515555555",
        email: "ana@example.com",
        website: "https://anaperez.fit",
        clientsEstimate: 12,
        estimatedMonthlyUsd: 22,
        source: "instagram",
        status: "demo",
        owner: "admin@x.com",
        nextFollowUpAtISO: "2026-12-20T12:00:00.000Z",
        lastContactAtISO: "2026-12-10T15:30:00.000Z",
        notes: "línea 1\nlínea 2",
        coachUid: null,
        createdAtISO: null,
        updatedAtISO: null,
      },
    ];
    const csv = buildCoachCrmCsv(leads);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("'=Ana"); // guardia anti-fórmula
    expect(csv).toContain('"Studio ""AP"""');
    const back = parseCoachCrmCsv(csv);
    expect(back.rows[0]).toMatchObject({
      name: "'=Ana",
      brand: 'Studio "AP"',
      instagram: "anaperez.fit",
      whatsapp: "'+5493515555555", // guardia anti-fórmula; normalizeWhatsapp lo limpia al importar
      clientsEstimate: "12",
      source: "instagram",
      status: "demo",
      nextFollowUpOn: "2026-12-20",
      notes: "línea 1\nlínea 2",
    });
  });
});
