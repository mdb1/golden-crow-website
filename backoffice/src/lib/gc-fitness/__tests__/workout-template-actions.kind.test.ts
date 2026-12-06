// workout-template-actions.kind.test.ts — gc-fitness#1734 (D1/D3/D7): the routine `kind` on the
// template writers and the library projection, against the in-memory Firestore (fake-c).
//
// The WIRE rule is the thing under test: `kind` is written ONLY as `"mobility"`; a strength
// routine OMITS the key (create) or DELETES it (update back to strength), so old docs and new
// strength docs are indistinguishable. fork / duplicate list their fields by hand, so each
// copies the kind explicitly — a regression there would silently turn a mobility routine
// into a counted workout on the copy.

import {
  FakeFirestore,
  setGcFitnessAuthEnv,
  tokensFor,
} from "@/lib/test-utils/fake-firestore-c";

const mockDb: { current: FakeFirestore | null } = { current: null };

jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({ get: () => undefined })),
}));
jest.mock("next-firebase-auth-edge", () => ({ getTokens: jest.fn() }));
jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockDb.current,
}));
jest.mock("firebase-admin/firestore", () =>
  jest.requireActual("@/lib/test-utils/fake-firestore-c").firestoreModuleMock,
);

import { getTokens } from "next-firebase-auth-edge";

import {
  createWorkoutTemplate,
  duplicateWorkoutTemplate,
  forkStandardWorkoutTemplate,
  listWorkoutTemplates,
  updateWorkoutTemplate,
} from "../workout-template-actions";
import { workoutTemplateSchema } from "../workout-template-schema";

const mockedGetTokens = getTokens as jest.MockedFunction<typeof getTokens>;
let db: FakeFirestore;

const EXERCISES = [
  { exerciseId: "ex-hip-cars", sets: 2, reps: 8, rest_seconds: 30, transition_rest_seconds: 60, order: 1 },
];

function templateDocs(): Array<{ id: string; data: Record<string, unknown> }> {
  return [...db.store.entries()]
    .filter(([p]) => p.startsWith("workout_templates/"))
    .map(([p, data]) => ({ id: p.split("/")[1], data }));
}

beforeEach(() => {
  setGcFitnessAuthEnv();
  db = new FakeFirestore();
  mockDb.current = db;
  mockedGetTokens.mockReset();
  mockedGetTokens.mockResolvedValue(tokensFor("coach-a", ["trainer"]) as never);

  db.seed("workout_templates/t-mob", {
    trainerId: "coach-a",
    name: { en: "Hips", es: "Caderas" },
    tag: "custom",
    tags: ["custom"],
    kind: "mobility",
    exercises: EXERCISES,
    deleted: false,
    version: 1,
  });
  db.seed("workout_templates/t-str", {
    trainerId: "coach-a",
    name: { en: "Legs", es: "Piernas" },
    tag: "legs",
    tags: ["legs"],
    exercises: EXERCISES,
    deleted: false,
    version: 1,
  });
  db.seed("workout_templates/t-std-mob", {
    trainerId: "__standard__",
    isStandard: true,
    name: { en: "Std mobility", es: "Movilidad std" },
    tag: "custom",
    kind: "mobility",
    exercises: EXERCISES,
    deleted: false,
    version: 1,
  });
  db.seed("workout_templates/t-std-str", {
    trainerId: "__standard__",
    isStandard: true,
    name: { en: "Std legs", es: "Piernas std" },
    tag: "legs",
    exercises: EXERCISES,
    deleted: false,
    version: 1,
  });
});

describe("schema", () => {
  it("accepts strength / mobility / absent and rejects anything else", () => {
    const base = { name: { en: "x", es: "x" }, tag: "custom", exercises: EXERCISES };
    expect(workoutTemplateSchema.parse(base).kind).toBeUndefined();
    expect(workoutTemplateSchema.parse({ ...base, kind: "mobility" }).kind).toBe("mobility");
    expect(workoutTemplateSchema.parse({ ...base, kind: "strength" }).kind).toBe("strength");
    expect(workoutTemplateSchema.safeParse({ ...base, kind: "yoga" }).success).toBe(false);
  });
});

describe("createWorkoutTemplate", () => {
  const input = { name: { en: "Hips", es: "Caderas" }, tag: "custom", exercises: EXERCISES };

  it("omits `kind` for a strength routine (explicit or absent) — never writes \"strength\"", async () => {
    const a = await createWorkoutTemplate({ ...input, kind: "strength" });
    const b = await createWorkoutTemplate(input);
    for (const { id } of [a, b]) {
      const doc = db.doc(`workout_templates/${id}`)!;
      expect(Object.prototype.hasOwnProperty.call(doc, "kind")).toBe(false);
    }
  });

  it("writes `kind: \"mobility\"` for a mobility routine", async () => {
    const { id } = await createWorkoutTemplate({ ...input, kind: "mobility" });
    expect(db.doc(`workout_templates/${id}`)).toMatchObject({ kind: "mobility", trainerId: "coach-a" });
  });
});

describe("updateWorkoutTemplate", () => {
  it("strength → mobility writes the key", async () => {
    await updateWorkoutTemplate("t-str", { kind: "mobility" });
    expect(db.doc("workout_templates/t-str")).toMatchObject({ kind: "mobility", version: 2 });
  });

  it("mobility → strength DELETES the key (the wire never carries \"strength\")", async () => {
    await updateWorkoutTemplate("t-mob", { kind: "strength" });
    const write = db.writes.find((w) => w.path === "workout_templates/t-mob" && w.op === "update");
    expect(write?.data?.kind).toEqual({ __fv: "delete" });
    expect(Object.prototype.hasOwnProperty.call(db.doc("workout_templates/t-mob"), "kind")).toBe(false);
  });

  it("a patch without `kind` leaves the stored kind untouched", async () => {
    await updateWorkoutTemplate("t-mob", { name: { en: "Hips v2", es: "Caderas v2" } });
    expect(db.doc("workout_templates/t-mob")).toMatchObject({ kind: "mobility", name: { en: "Hips v2", es: "Caderas v2" } });
  });
});

describe("fork / duplicate copy the kind by hand", () => {
  it("forkStandardWorkoutTemplate keeps mobility and omits the key for strength", async () => {
    const mob = await forkStandardWorkoutTemplate("t-std-mob");
    const str = await forkStandardWorkoutTemplate("t-std-str");
    expect(db.doc(`workout_templates/${mob.id}`)).toMatchObject({ kind: "mobility", sourceTemplateId: "t-std-mob" });
    expect(Object.prototype.hasOwnProperty.call(db.doc(`workout_templates/${str.id}`), "kind")).toBe(false);
  });

  it("duplicateWorkoutTemplate keeps mobility and omits the key for strength", async () => {
    const mob = await duplicateWorkoutTemplate("t-mob");
    const str = await duplicateWorkoutTemplate("t-str");
    expect(db.doc(`workout_templates/${mob.id}`)).toMatchObject({ kind: "mobility", name: { en: "Hips (copy)", es: "Caderas (copia)" } });
    expect(Object.prototype.hasOwnProperty.call(db.doc(`workout_templates/${str.id}`), "kind")).toBe(false);
  });
});

describe("listWorkoutTemplates", () => {
  it("projects `kind` on every row — absent ⇒ strength", async () => {
    const { templates } = await listWorkoutTemplates();
    const byId = new Map(templates.map((t) => [t.id, t.kind]));
    expect(byId.get("t-mob")).toBe("mobility");
    expect(byId.get("t-std-mob")).toBe("mobility");
    expect(byId.get("t-str")).toBe("strength");
    expect(byId.get("t-std-str")).toBe("strength");
    expect(templateDocs().length).toBe(4);
  });
});
