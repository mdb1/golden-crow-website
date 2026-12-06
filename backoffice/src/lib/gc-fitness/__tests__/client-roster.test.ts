// __tests__/client-roster.test.ts
//
// `listClients` (the cached roster every gc-fitness page reads) and
// `listClientsForRoster` (the /gc-fitness/clients aggregator: activity,
// compliance, unread, workouts, habits, goals, nutrition, attention).
//
// The Firestore surface is the in-memory fake (group c); `getCurrentTrainer`,
// `getTrainerTimezone` and Firebase Auth `getUsers` are mocked; React `cache`
// and Next `unstable_cache` are pass-throughs that RECORD how they were wired
// (the per-trainer cache key is the cross-trainer-leak mitigation T-0z9-01).
//
// Clock: frozen at Wednesday 2026-06-17 15:00Z. Clients default to UTC.

import { FakeFirestore, FakeTimestamp } from "@/lib/test-utils/fake-firestore-c";

const mockDb: { current: FakeFirestore | null } = { current: null };
const mockGetUsers = jest.fn();
jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessFirestore: () => mockDb.current,
  gcFitnessAuth: () => ({ getUsers: (ids: Array<{ uid: string }>) => mockGetUsers(ids) }),
}));
jest.mock("firebase-admin/firestore", () =>
  jest.requireActual("@/lib/test-utils/fake-firestore-c").firestoreModuleMock,
);

const mockGetCurrentTrainer = jest.fn();
jest.mock("@/lib/gc-fitness/auth-helpers", () => ({
  getCurrentTrainer: () => mockGetCurrentTrainer(),
}));
const mockTrainerTz = jest.fn(async () => "UTC");
jest.mock("@/lib/gc-fitness/trainer-timezone", () => ({
  getTrainerTimezone: () => mockTrainerTz(),
}));

// `unstable_cache` runs at module load (before this file's consts initialise),
// so its wiring is recorded on globalThis, and every call through the cached
// function records the argument it was keyed by.
type CacheWiring = { keyParts: string[]; opts: unknown; args: unknown[][] };
const cacheWiring = (): CacheWiring[] =>
  ((globalThis as { __rosterCache?: CacheWiring[] }).__rosterCache ??= []);
jest.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown, keyParts: string[], opts: unknown) => {
    const g = globalThis as { __rosterCache?: Array<{ keyParts: string[]; opts: unknown; args: unknown[][] }> };
    const entry = { keyParts, opts, args: [] as unknown[][] };
    (g.__rosterCache ??= []).push(entry);
    return (...args: unknown[]) => {
      entry.args.push(args);
      return fn(...args);
    };
  },
}));
jest.mock("react", () => ({
  ...jest.requireActual("react"),
  cache: (fn: unknown) => fn,
}));

import { listClients, listClientsForRoster, type ClientRosterRow } from "../client-roster";
import { CLIENT_STATS_VERSION } from "../client-stats";

const TRAINER = { uid: "coach-a", email: "a@example.com", role: "trainer", roles: ["trainer"] };
const NOW = new Date("2026-06-17T15:00:00Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const at = (iso: string) => FakeTimestamp.fromDate(new Date(iso));
const ago = (ms: number) => FakeTimestamp.fromDate(new Date(NOW.getTime() - ms));

let db: FakeFirestore;
/** uids Firebase Auth knows about; `null` = every uid exists. */
let authUids: Set<string> | null;

function seedClient(uid: string, data: Record<string, unknown> = {}) {
  db.seed(`users/${uid}`, { coachId: TRAINER.uid, role: "client", email: `${uid}@example.com`, displayName: uid, ...data });
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  db = new FakeFirestore();
  mockDb.current = db;
  authUids = null;
  mockGetUsers.mockReset().mockImplementation(async (ids: Array<{ uid: string }>) => ({
    users: ids.filter(({ uid }) => authUids === null || authUids.has(uid)).map(({ uid }) => ({ uid })),
    notFound: [],
  }));
  mockGetCurrentTrainer.mockReset().mockResolvedValue(TRAINER);
  mockTrainerTz.mockReset().mockResolvedValue("UTC");
});
afterEach(() => jest.useRealTimers());

// ───────────────────────────── listClients ─────────────────────────────

describe("listClients", () => {
  it("is ONE 60s data cache whose entry is keyed by the session trainer's uid (T-0z9-01)", async () => {
    expect(cacheWiring().map((w) => [w.keyParts, w.opts])).toEqual([
      [["gc-fitness-roster"], { revalidate: 60, tags: ["gc-fitness-roster"] }],
    ]);
    const before = cacheWiring()[0].args.length;
    mockGetCurrentTrainer.mockResolvedValueOnce({ ...TRAINER, uid: "coach-z" });
    await listClients();
    expect(cacheWiring()[0].args.slice(before)).toEqual([["coach-z"]]);
  });

  it("propagates Forbidden and reads nothing without a trainer session", async () => {
    mockGetCurrentTrainer.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(listClients()).rejects.toThrow("Forbidden");
    expect(db.queries).toEqual([]);
  });

  it("queries ONLY the calling trainer's clients and mirrors", async () => {
    await listClients();
    expect(db.queries).toEqual([
      {
        collection: "users",
        filters: [
          { field: "coachId", op: "==", value: "coach-a" },
          { field: "role", op: "==", value: "client" },
        ],
        orderBy: [],
        limit: null,
      },
      { collection: "user_mirror", filters: [{ field: "coachId", op: "==", value: "coach-a" }], orderBy: [], limit: null },
    ]);
  });

  it("never returns another trainer's client or a non-client user", async () => {
    seedClient("mine");
    db.seed("users/theirs", { coachId: "coach-b", role: "client", email: "t@x.com" });
    db.seed("users/coach-like", { coachId: "coach-a", role: "trainer", email: "c@x.com" });
    db.seed("user_mirror/their@x.com", { coachId: "coach-b", email: "their@x.com" });
    expect((await listClients()).map((r) => r.uid)).toEqual(["mine"]);
  });

  it("maps an active /users doc into the wire row", async () => {
    seedClient("c1", {
      email: "ana@example.com",
      displayName: "Ana",
      createdAt: at("2026-01-02T03:04:05Z"),
      timezone: "America/Argentina/Buenos_Aires",
      photoURL: "https://img/ana.jpg",
      birthDate: "1990-06-15",
      coachNickname: "Anita",
      autoAssignedCoach: true,
    });
    expect(await listClients()).toEqual([
      {
        uid: "c1",
        email: "ana@example.com",
        displayName: "Anita",
        createdAt: "2026-01-02T03:04:05.000Z",
        timezone: "America/Argentina/Buenos_Aires",
        photoURL: "https://img/ana.jpg",
        birthDate: "1990-06-15",
        coachNickname: "Anita",
        pendingProvisioning: false,
        autoAssignedCoach: true,
      },
    ]);
  });

  it("tolerates missing / mistyped optional fields", async () => {
    db.seed("users/bare", { coachId: "coach-a", role: "client", timezone: 3, photoURL: {}, autoAssignedCoach: "yes", createdAt: "2026-02-01" });
    const [row] = await listClients();
    expect(row).toEqual({
      uid: "bare",
      email: "",
      displayName: "bare",
      createdAt: "2026-02-01",
      timezone: null,
      photoURL: null,
      birthDate: null,
      coachNickname: null,
      pendingProvisioning: false,
      autoAssignedCoach: false,
    });
  });

  it("adds pending mirror rows (lower-cased email, trimmed name / email fallback), deduped against active emails", async () => {
    seedClient("c1", { email: "Active@Example.com" });
    db.seed("user_mirror/active@example.com", { coachId: "coach-a", email: "  ACTIVE@example.com " });
    db.seed("user_mirror/new@example.com", { coachId: "coach-a", email: "New@Example.com", displayName: "  Nuevo  " });
    db.seed("user_mirror/noemail@example.com", { coachId: "coach-a", displayName: "   " });
    const rows = await listClients();
    expect(rows.filter((r) => r.pendingProvisioning)).toEqual([
      {
        uid: "mirror:noemail@example.com",
        email: "noemail@example.com",
        displayName: "noemail@example.com",
        createdAt: null,
        timezone: null,
        photoURL: null,
        birthDate: null,
        coachNickname: null,
        pendingProvisioning: true,
        autoAssignedCoach: false,
      },
      expect.objectContaining({ uid: "mirror:new@example.com", email: "new@example.com", displayName: "Nuevo" }),
    ]);
    expect(rows).toHaveLength(3);
  });

  it("sorts by the coach-visible name, case-insensitively", async () => {
    seedClient("u1", { displayName: "bruno" });
    seedClient("u2", { displayName: "Ana" });
    seedClient("u3", { displayName: "zoe", coachNickname: "Carla" });
    db.seed("user_mirror/b@x.com", { coachId: "coach-a", email: "b@x.com", displayName: "Beto" });
    expect((await listClients()).map((r) => r.displayName)).toEqual(["Ana", "Beto", "bruno", "Carla"]);
  });

  describe("#270 orphaned /users docs", () => {
    it("drops a client whose Auth account no longer exists", async () => {
      seedClient("live");
      seedClient("orphan");
      authUids = new Set(["live"]);
      expect((await listClients()).map((r) => r.uid)).toEqual(["live"]);
    });

    it("an orphan's email no longer suppresses that person's pending mirror row", async () => {
      seedClient("orphan", { email: "same@example.com" });
      db.seed("user_mirror/same@example.com", { coachId: "coach-a", email: "same@example.com" });
      authUids = new Set();
      expect((await listClients()).map((r) => r.uid)).toEqual(["mirror:same@example.com"]);
    });

    it("fails OPEN when the Auth lookup throws (keeps everyone)", async () => {
      seedClient("a");
      seedClient("b");
      mockGetUsers.mockRejectedValueOnce(new Error("auth/internal-error"));
      expect((await listClients()).map((r) => r.uid)).toEqual(["a", "b"]);
    });

    it("looks up uids in batches of 100 and skips the lookup with no active clients", async () => {
      await listClients();
      expect(mockGetUsers).not.toHaveBeenCalled();
      for (let i = 0; i < 205; i += 1) seedClient(`u${String(i).padStart(3, "0")}`);
      await listClients();
      expect(mockGetUsers.mock.calls.map(([ids]) => ids.length)).toEqual([100, 100, 5]);
    });
  });
});

// ───────────────────────── listClientsForRoster ─────────────────────────

async function rosterRow(uid: string): Promise<ClientRosterRow> {
  const rows = await listClientsForRoster();
  const row = rows.find((r) => r.uid === uid);
  if (!row) throw new Error(`no roster row for ${uid}`);
  return row;
}

/** What the gc-fitness `clientStatsDirty*` triggers do on a source write (#506). */
function markStatsDirty(clientId: string, atMs: number = Date.now()) {
  const cur = db.doc(`client_stats/${clientId}`);
  if (cur) db.seed(`client_stats/${clientId}`, { ...cur, dirtyAt: FakeTimestamp.fromMillis(atMs) });
}

function seedHabit(id: string, clientId: string, data: Record<string, unknown> = {}) {
  db.seed(`habits/${id}`, { clientId, type: "binary", ...data });
}
function seedHabitLog(id: string, clientId: string, habitId: string, civilDate: string, data: Record<string, unknown> = {}) {
  db.seed(`habit_logs/${id}`, { clientId, habitId, civilDate, value: true, ...data });
}

describe("listClientsForRoster", () => {
  it("propagates Forbidden", async () => {
    mockGetCurrentTrainer.mockRejectedValue(new Error("Forbidden"));
    await expect(listClientsForRoster()).rejects.toThrow("Forbidden");
  });

  it("a brand-new active client: zeros, no activity, nothing scheduled → needs attention, no nutrition plan", async () => {
    seedClient("c1", { displayName: "Ana" });
    expect(await rosterRow("c1")).toEqual({
      uid: "c1",
      email: "c1@example.com",
      displayName: "Ana",
      createdAt: null,
      photoURL: null,
      timezone: null,
      source: "active",
      pendingProvisioning: false,
      autoAssignedCoach: false,
      lastActivityAt: null,
      lastActivityKind: null,
      thisWeekComplianceRatio: 0,
      prevWeekComplianceRatio: null,
      billing: null,
      unreadChatCount: 0,
      missedWorkoutsLast7Days: 0,
      needsAttention: true,
      needsAttentionReasons: ["inactive", "nothingAssigned"],
      habitsCompletedThisWeek: 0,
      habitsScheduledThisWeek: 0,
      nutritionRatio7Days: null,
      nutritionHasActivePlan: false,
      nutritionNeverHadPlan: true,
      workoutsCompletedThisMonth: 0,
      workoutsScheduledThisMonth: 0,
      goalsCount: { short: 0, medium: 0, long: 0 },
    });
  });

  it("a pending (mirror) client is never flagged and reads no per-client data under a real uid", async () => {
    db.seed("user_mirror/p@x.com", { coachId: "coach-a", email: "p@x.com" });
    const rows = await listClientsForRoster();
    expect(rows).toEqual([
      expect.objectContaining({
        uid: "mirror:p@x.com",
        source: "pending",
        pendingProvisioning: true,
        autoAssignedCoach: false,
        needsAttention: false,
        needsAttentionReasons: [],
        lastActivityAt: null,
      }),
    ]);
    // No duplicate pending row even though BOTH listClients and the roster's own
    // mirror query return this doc.
    expect(rows).toHaveLength(1);
  });

  describe("lastActivityAt", () => {
    it("is the max across workout startedAt, habit-log timestamps and progress photos", async () => {
      seedClient("c1");
      db.seed("workout_logs/w1", { clientId: "c1", startedAt: ago(2 * DAY) });
      db.seed("habit_logs/h1", { clientId: "c1", habitId: "x", civilDate: "2026-06-16", loggedAt: ago(30 * HOUR) });
      db.seed("progress_photos/p1", { clientId: "c1", createdAt: ago(5 * HOUR) });
      const row = await rosterRow("c1");
      expect(row.lastActivityAt).toBe(new Date(NOW.getTime() - 5 * HOUR).toISOString());
      expect(row.needsAttentionReasons).not.toContain("inactive");
    });

    it("reads a habit log's updatedAt/createdAt when loggedAt is missing (260528), and ISO strings", async () => {
      seedClient("c1");
      db.seed("habit_logs/h1", { clientId: "c1", habitId: "x", updatedAt: "2026-06-17T09:00:00.000Z" });
      db.seed("habit_logs/h2", { clientId: "c1", habitId: "x", createdAt: at("2026-06-17T08:00:00Z") });
      expect((await rosterRow("c1")).lastActivityAt).toBe("2026-06-17T09:00:00.000Z");
    });

    it("ignores soft-deleted habit logs and chat messages (a trainer's message is not client activity)", async () => {
      seedClient("c1");
      db.seed("habit_logs/h1", { clientId: "c1", habitId: "x", loggedAt: ago(HOUR), deleted: true });
      db.seed("chats/c1", { lastMessageAt: ago(HOUR) });
      db.seed("chats/c1/messages/m1", { createdAt: ago(HOUR), senderId: "c1" });
      expect((await rosterRow("c1")).lastActivityAt).toBeNull();
    });

    it("needs attention once the latest activity is older than 72h", async () => {
      seedClient("old");
      seedClient("edge");
      db.seed("workout_logs/w1", { clientId: "old", startedAt: ago(72 * HOUR + 1) });
      db.seed("workout_logs/w2", { clientId: "edge", startedAt: ago(72 * HOUR) });
      const rows = await listClientsForRoster();
      expect(rows.find((r) => r.uid === "old")?.needsAttentionReasons).toContain("inactive");
      expect(rows.find((r) => r.uid === "edge")?.needsAttentionReasons).not.toContain("inactive");
    });

    it("a failing progress-photo query is tolerated", async () => {
      seedClient("c1");
      db.seed("workout_logs/w1", { clientId: "c1", startedAt: ago(HOUR) });
      db.failQueryWhen((q) => q.collection === "progress_photos");
      expect((await rosterRow("c1")).lastActivityAt).toBe(new Date(NOW.getTime() - HOUR).toISOString());
    });
  });

  describe("unreadChatCount (trainer's POV only)", () => {
    it.each([
      ["nested map", { unreadCount: { "coach-a": 4, "c1": 9 } }, 4],
      ["legacy flat field", { "unreadCount.coach-a": 3 }, 3],
      ["nested wins over legacy", { unreadCount: { "coach-a": 2 }, "unreadCount.coach-a": 7 }, 2],
      ["another trainer's counter is never shown", { unreadCount: { "coach-b": 5 } }, 0],
      ["negative clamps to 0", { unreadCount: { "coach-a": -2 } }, 0],
      ["non-number ignored", { unreadCount: { "coach-a": "3" } }, 0],
    ])("%s", async (_label, chat, expected) => {
      seedClient("c1");
      db.seed("chats/c1", chat);
      expect((await rosterRow("c1")).unreadChatCount).toBe(expected);
    });

    it("no chat doc → 0", async () => {
      seedClient("c1");
      expect((await rosterRow("c1")).unreadChatCount).toBe(0);
    });
  });

  describe("workouts", () => {
    it("missed = assignments scheduled in [today−7, today] minus logs started in the last 7×24h", async () => {
      seedClient("c1");
      for (const [id, date] of [
        ["a1", "2026-06-10"], // today − 7: inside the window (8 civil days)
        ["a2", "2026-06-12"],
        ["a3", "2026-06-17"],
        ["a-old", "2026-06-09"],
        ["a-future", "2026-06-18"],
      ]) {
        db.seed(`workout_assignments/${id}`, { clientId: "c1", scheduledFor: date });
      }
      db.seed("workout_logs/w-in", { clientId: "c1", startedAt: ago(DAY) });
      db.seed("workout_logs/w-out", { clientId: "c1", startedAt: ago(8 * DAY) });
      expect((await rosterRow("c1")).missedWorkoutsLast7Days).toBe(2);
    });

    it("gc-fitness#1734: mobility assignments and logs count toward NOTHING (missed, month, soon)", async () => {
      seedClient("c1");
      // Two strength assignments inside the window, one done (strength log) → missed = 1.
      db.seed("workout_assignments/s1", { clientId: "c1", scheduledFor: "2026-06-12", templateSnapshot: { name: "Legs" } });
      db.seed("workout_assignments/s2", { clientId: "c1", scheduledFor: "2026-06-15", templateSnapshot: { name: "Push" } });
      db.seed("workout_logs/w-str", { clientId: "c1", startedAt: ago(DAY) });
      // Three mobility assignments (one "missed", two future/"soon") and a mobility log: if any
      // of them counted, missed would read 0 or 2 instead of 1, and the month counts would shift.
      db.seed("workout_assignments/m1", { clientId: "c1", scheduledFor: "2026-06-13", status: "scheduled", templateSnapshot: { name: "Hips", kind: "mobility" } });
      db.seed("workout_assignments/m2", { clientId: "c1", scheduledFor: "2026-06-16", status: "completed", templateSnapshot: { name: "Hips", kind: "mobility" } });
      db.seed("workout_assignments/m3", { clientId: "c1", scheduledFor: "2026-06-18", templateSnapshot: { name: "Hips", kind: "mobility" } });
      db.seed("workout_logs/w-mob", { clientId: "c1", startedAt: ago(2 * HOUR), kind: "mobility", templateSnapshot: { kind: "mobility" } });
      const row = await rosterRow("c1");
      expect(row.missedWorkoutsLast7Days).toBe(1);
      expect([row.workoutsCompletedThisMonth, row.workoutsScheduledThisMonth]).toEqual([0, 2]);
      // The mobility session is still ACTIVITY: the client did something 2h ago.
      expect(row.lastActivityAt).toBe(new Date(NOW.getTime() - 2 * HOUR).toISOString());
    });

    it("missed never goes negative (more logs than assignments)", async () => {
      seedClient("c1");
      db.seed("workout_logs/w1", { clientId: "c1", startedAt: ago(HOUR) });
      db.seed("workout_logs/w2", { clientId: "c1", startedAt: ago(2 * HOUR) });
      expect((await rosterRow("c1")).missedWorkoutsLast7Days).toBe(0);
    });

    it("month counts BOTH come from this month's assignments; completed = status completed", async () => {
      seedClient("c1");
      db.seed("workout_assignments/m1", { clientId: "c1", scheduledFor: "2026-06-01", status: "completed" });
      db.seed("workout_assignments/m2", { clientId: "c1", scheduledFor: "2026-06-30", status: "pending" });
      db.seed("workout_assignments/m3", { clientId: "c1", scheduledFor: "2026-06-17", status: "completed" });
      db.seed("workout_assignments/prev", { clientId: "c1", scheduledFor: "2026-05-31", status: "completed" });
      db.seed("workout_assignments/next", { clientId: "c1", scheduledFor: "2026-07-01", status: "completed" });
      // A log finished this month for a previous month's assignment must NOT count.
      db.seed("workout_logs/w1", { clientId: "c1", startedAt: ago(HOUR), status: "completed" });
      const row = await rosterRow("c1");
      expect([row.workoutsCompletedThisMonth, row.workoutsScheduledThisMonth]).toEqual([2, 3]);
    });

    it("the month is the CLIENT'S month: 1 July 01:00 in Kiritimati is still June in UTC", async () => {
      jest.setSystemTime(new Date("2026-06-30T12:00:00Z")); // 2026-07-01 02:00 on Kiritimati
      seedClient("kiri", { timezone: "Pacific/Kiritimati" });
      seedClient("utc", { timezone: "UTC" });
      for (const uid of ["kiri", "utc"]) {
        db.seed(`workout_assignments/${uid}-jun`, { clientId: uid, scheduledFor: "2026-06-30" });
        db.seed(`workout_assignments/${uid}-jul`, { clientId: uid, scheduledFor: "2026-07-01" });
        db.seed(`workout_assignments/${uid}-jul2`, { clientId: uid, scheduledFor: "2026-07-02" });
      }
      const rows = await listClientsForRoster();
      expect(rows.find((r) => r.uid === "kiri")?.workoutsScheduledThisMonth).toBe(2);
      expect(rows.find((r) => r.uid === "utc")?.workoutsScheduledThisMonth).toBe(1);
    });

    it("a client without a timezone uses the TRAINER's zone, not UTC", async () => {
      jest.setSystemTime(new Date("2026-06-30T12:00:00Z"));
      mockTrainerTz.mockResolvedValue("Pacific/Kiritimati");
      seedClient("c1");
      db.seed("workout_assignments/jul", { clientId: "c1", scheduledFor: "2026-07-01" });
      expect((await rosterRow("c1")).workoutsScheduledThisMonth).toBe(1);
    });
  });

  // gc-fitness#1504 — a coach swap leaves the former coach's plan on the client.
  describe("what a former coach left on the plan (#1504)", () => {
    function seedSwapped() {
      seedClient("c1");
      const assignment = (trainerId: string, scheduledFor: string, status = "scheduled") => ({
        clientId: "c1",
        trainerId,
        scheduledFor,
        status,
      });
      db.seed("workout_assignments/old-overdue-1", assignment("coach-old", "2026-06-15", "missed"));
      db.seed("workout_assignments/old-overdue-2", assignment("coach-old", "2026-06-16"));
      db.seed("workout_assignments/old-done", assignment("coach-old", "2026-06-14", "completed"));
      db.seed("workout_assignments/mine", assignment(TRAINER.uid, "2026-06-16", "completed"));
    }

    it("doesn't count their overdue workouts in «faltó a N»", async () => {
      seedSwapped();
      expect((await rosterRow("c1")).missedWorkoutsLast7Days).toBe(1);
    });

    it("doesn't count their workouts in the month", async () => {
      seedSwapped();
      const row = await rosterRow("c1");
      expect([row.workoutsCompletedThisMonth, row.workoutsScheduledThisMonth]).toEqual([1, 1]);
    });

    it("doesn't count their habits in compliance or the week's habit counts", async () => {
      seedClient("c1");
      seedHabit("old", "c1", { trainerId: "coach-old" });
      seedHabit("mine", "c1", { trainerId: TRAINER.uid });
      seedHabitLog("l-mine", "c1", "mine", "2026-06-17");
      seedHabitLog("l-old", "c1", "old", "2026-06-17");
      const row = await rosterRow("c1");
      expect(row.habitsScheduledThisWeek).toBe(7);
      expect(row.habitsCompletedThisWeek).toBe(1);
    });
  });

  describe("habits", () => {
    it("compliance = mean over live habits of (completed days / 7); deleted habits excluded", async () => {
      seedClient("c1");
      seedHabit("h-full", "c1");
      seedHabit("h-half", "c1");
      seedHabit("h-gone", "c1", { deleted: true });
      for (const d of ["11", "12", "13", "14", "15", "16", "17"]) seedHabitLog(`f${d}`, "c1", "h-full", `2026-06-${d}`);
      seedHabitLog("x1", "c1", "h-half", "2026-06-17");
      seedHabitLog("x2", "c1", "h-gone", "2026-06-17");
      const row = await rosterRow("c1");
      expect(row.thisWeekComplianceRatio).toBeCloseTo((7 / 7 + 1 / 7) / 2, 10);
      expect(row.habitsScheduledThisWeek).toBe(14);
      expect(row.habitsCompletedThisWeek).toBe(8);
    });

    it("a client-created habit without a `deleted` field counts (#437)", async () => {
      seedClient("c1");
      db.seed("habits/own", { clientId: "c1", clientOwned: true });
      seedHabitLog("l", "c1", "own", "2026-06-17");
      const row = await rosterRow("c1");
      expect([row.habitsScheduledThisWeek, row.habitsCompletedThisWeek]).toEqual([7, 1]);
    });

    it("only TRUE / legacy-truthy, non-deleted logs inside the 7 civil days complete", async () => {
      seedClient("c1");
      seedHabit("h", "c1");
      seedHabitLog("ok", "c1", "h", "2026-06-17");
      seedHabitLog("legacy-num", "c1", "h", "2026-06-16", { value: 1 });
      seedHabitLog("false", "c1", "h", "2026-06-15", { value: false });
      seedHabitLog("zero", "c1", "h", "2026-06-14", { value: 0 });
      seedHabitLog("deleted", "c1", "h", "2026-06-13", { deleted: true });
      seedHabitLog("old", "c1", "h", "2026-06-10"); // today − 7: outside the 7-day window
      seedHabitLog("no-habit", "c1", "", "2026-06-12");
      const row = await rosterRow("c1");
      expect(row.habitsCompletedThisWeek).toBe(2);
      expect(row.thisWeekComplianceRatio).toBeCloseTo(2 / 7, 10);
    });

    it("scheduled per cadence: daily 7, weekly by ISO weekday, monthly by day, one-time skipped", async () => {
      // Window 2026-06-11 (Thu) … 2026-06-17 (Wed).
      seedClient("c1");
      seedHabit("daily", "c1", { scheduleCadence: "daily" });
      seedHabit("weekly", "c1", { scheduleCadence: "weekly", scheduleWeekdays: [1, 7], weekdayFormat: "iso" }); // Mon 15 + Sun 14
      seedHabit("monthly", "c1", { scheduleCadence: "monthly", scheduleMonthDays: [11, 17, 25] });
      seedHabit("monthly-single", "c1", { scheduleCadence: "monthly", scheduleDayOfMonth: 12 });
      seedHabit("once", "c1", { scheduleType: "one-time", startsOn: "2026-06-17" });
      expect((await rosterRow("c1")).habitsScheduledThisWeek).toBe(7 + 2 + 2 + 1);
    });

    it("#535: prevWeekComplianceRatio is the same math over the 7 days before (null with nothing scheduled then)", async () => {
      // This window 2026-06-11 … 06-17, the previous one 06-04 … 06-10.
      seedClient("c1");
      seedHabit("daily", "c1", { scheduleCadence: "daily" });
      for (const day of ["2026-06-04", "2026-06-05", "2026-06-06", "2026-06-07", "2026-06-08", "2026-06-09", "2026-06-10"]) {
        seedHabitLog(`prev-${day}`, "c1", "daily", day);
      }
      seedHabitLog("this-1", "c1", "daily", "2026-06-17");
      const row = await rosterRow("c1");
      expect(row.prevWeekComplianceRatio).toBe(1);
      expect(row.thisWeekComplianceRatio).toBeCloseTo(1 / 7);
      // The extra week of logs must not leak into this week's counts.
      expect(row.habitsCompletedThisWeek).toBe(1);
    });

    it("habit-log query falls back to an unwindowed read when the windowed one fails (index building)", async () => {
      seedClient("c1");
      seedHabit("h", "c1");
      seedHabitLog("l", "c1", "h", "2026-06-17");
      db.failQueryWhen((q) => q.collection === "habit_logs" && q.filters.some((f) => f.field === "civilDate"));
      expect((await rosterRow("c1")).habitsCompletedThisWeek).toBe(1);
      expect(db.queries.filter((q) => q.collection === "habit_logs").map((q) => q.limit)).toEqual(
        expect.arrayContaining([400]),
      );
    });

    it("warns when the raw habit fetch hits the 150 cap", async () => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      seedClient("c1");
      for (let i = 0; i < 150; i += 1) seedHabit(`h${i}`, "c1", { deleted: true });
      await rosterRow("c1");
      expect(warn).toHaveBeenCalledWith(
        "[gc-fitness/roster] habit fetch hit its cap — live habits may be truncated",
        { clientId: "c1", cap: 150 },
      );
      warn.mockRestore();
    });

    // Regression (#451): thisWeekComplianceRatio used to divide completed days
    // by 7 for EVERY habit, so a weekly habit scheduled Mon+Thu that the client
    // did on both days showed 2/7 ≈ 29%. The denominator is now the scheduled
    // days per `isHabitScheduledOn` (twin of iOS `HabitSchedule.isActive`).
    it("a weekly habit done on every scheduled day reads as 100% compliance", async () => {
      seedClient("c1");
      seedHabit("weekly", "c1", { scheduleCadence: "weekly", scheduleWeekdays: [1, 4], weekdayFormat: "iso" });
      seedHabitLog("mon", "c1", "weekly", "2026-06-15");
      seedHabitLog("thu", "c1", "weekly", "2026-06-11");
      expect((await rosterRow("c1")).thisWeekComplianceRatio).toBe(1);
    });

    it("a habit with no scheduled day in the window doesn't drag the average (#451)", async () => {
      // Window 2026-06-11 … 2026-06-17; the monthly day (25) falls outside it.
      seedClient("c1");
      seedHabit("daily", "c1");
      seedHabit("monthly", "c1", { scheduleCadence: "monthly", scheduleMonthDays: [25] });
      for (const d of ["11", "12", "13", "14", "15", "16", "17"]) seedHabitLog(`d${d}`, "c1", "daily", `2026-06-${d}`);
      expect((await rosterRow("c1")).thisWeekComplianceRatio).toBe(1);
    });

    it("days before a habit's startsOn are not in the denominator (#451)", async () => {
      seedClient("c1");
      seedHabit("new", "c1", { startsOn: "2026-06-16" });
      seedHabitLog("a", "c1", "new", "2026-06-16");
      seedHabitLog("b", "c1", "new", "2026-06-17");
      expect((await rosterRow("c1")).thisWeekComplianceRatio).toBe(1);
    });
  });

  describe("goals", () => {
    it("buckets the trainer's goals per client by horizon in ONE query", async () => {
      seedClient("c1");
      seedClient("c2");
      db.seed("client_goals/g1", { coachId: "coach-a", clientId: "c1", horizon: "short" });
      db.seed("client_goals/g2", { coachId: "coach-a", clientId: "c1", horizon: "short" });
      db.seed("client_goals/g3", { coachId: "coach-a", clientId: "c1", horizon: "long" });
      db.seed("client_goals/g4", { coachId: "coach-a", clientId: "c1", horizon: "someday" });
      db.seed("client_goals/g5", { coachId: "coach-a", clientId: "c2", horizon: "medium" });
      db.seed("client_goals/g6", { coachId: "coach-b", clientId: "c2", horizon: "long" });
      db.seed("client_goals/g7", { coachId: "coach-a", horizon: "long" });
      const rows = await listClientsForRoster();
      expect(rows.find((r) => r.uid === "c1")?.goalsCount).toEqual({ short: 2, medium: 0, long: 1 });
      expect(rows.find((r) => r.uid === "c2")?.goalsCount).toEqual({ short: 0, medium: 1, long: 0 });
      expect(db.queries.filter((q) => q.collection === "client_goals")).toHaveLength(1);
    });

    it("a failing goals query renders 0/0/0 instead of failing the roster", async () => {
      seedClient("c1");
      db.failQueryWhen((q) => q.collection === "client_goals");
      expect((await rosterRow("c1")).goalsCount).toEqual({ short: 0, medium: 0, long: 0 });
    });
  });

  it("carries the nutrition summary through (active plan, 7-day ratio)", async () => {
    seedClient("c1");
    db.seed("nutrition_plans/p1", {
      clientId: "c1",
      startsOn: "2026-06-01",
      endsOn: null,
      name: { en: "Cut", es: "Definición" },
      meals: [{ mealId: "m1", name: { en: "B", es: "D" }, moment: "breakfast", options: [], order: 0 }],
      targets: {},
    });
    db.seed("nutrition_logs/c1_2026-06-17", {
      clientId: "c1",
      civilDate: "2026-06-17",
      planId: "p1",
      meals: { m1: { status: "done" } },
      targetsSnapshot: { daily: {}, meals: [{ mealId: "m1", name: { en: "B", es: "D" }, order: 0, targets: null }] },
    });
    const row = await rosterRow("c1");
    expect(row).toMatchObject({ nutritionHasActivePlan: true, nutritionNeverHadPlan: false });
    expect(row.nutritionRatio7Days).toBeCloseTo(1 / 7, 10);
  });

  it("sorts: active before pending, most recent activity first, no-activity by name", async () => {
    seedClient("quiet-b", { displayName: "bea" });
    seedClient("quiet-a", { displayName: "Alex" });
    seedClient("recent", { displayName: "Zed" });
    seedClient("older", { displayName: "Abe" });
    db.seed("workout_logs/w1", { clientId: "recent", startedAt: ago(HOUR) });
    db.seed("workout_logs/w2", { clientId: "older", startedAt: ago(DAY) });
    db.seed("user_mirror/aaa@x.com", { coachId: "coach-a", email: "aaa@x.com" });
    expect((await listClientsForRoster()).map((r) => r.uid)).toEqual([
      "recent",
      "older",
      "quiet-a",
      "quiet-b",
      "mirror:aaa@x.com",
    ]);
  });

  describe("#499 — attention reasons beyond inactivity", () => {
    // An active client: a workout 1h ago keeps «inactive» off every case below.
    function seedActive(uid: string) {
      seedClient(uid);
      db.seed(`workout_logs/${uid}-w`, { clientId: uid, startedAt: ago(HOUR) });
    }
    const reasonsOf = async (uid: string) => (await rosterRow(uid)).needsAttentionReasons;

    it("nothingAssigned: no workout in [today, today+3] and no habit scheduled in it", async () => {
      seedActive("c1");
      db.seed("workout_assignments/far", { clientId: "c1", scheduledFor: "2026-06-21" });
      expect(await reasonsOf("c1")).toEqual(["nothingAssigned"]);
    });

    it("a workout on the last day of the window covers the client", async () => {
      seedActive("c1");
      db.seed("workout_assignments/a", { clientId: "c1", scheduledFor: "2026-06-20" });
      expect(await reasonsOf("c1")).toEqual([]);
    });

    it("a daily habit covers the client; a soft-deleted one or a former coach's does not", async () => {
      seedActive("ok");
      seedHabit("h-ok", "ok", { scheduleCadence: "daily" });
      seedActive("del");
      seedHabit("h-del", "del", { scheduleCadence: "daily", deleted: true });
      seedActive("old");
      seedHabit("h-old", "old", { scheduleCadence: "daily", trainerId: "coach-z" });
      const rows = await listClientsForRoster();
      const by = (uid: string) => rows.find((r) => r.uid === uid)!.needsAttentionReasons;
      expect(by("ok")).toEqual([]);
      expect(by("del")).toEqual(["nothingAssigned"]);
      expect(by("old")).toEqual(["nothingAssigned"]);
    });

    it("missedWorkouts: a past, not-completed assignment of the last 7 days; today is not a miss yet", async () => {
      seedActive("c1");
      db.seed("workout_assignments/today", { clientId: "c1", scheduledFor: "2026-06-17" });
      db.seed("workout_assignments/done", { clientId: "c1", scheduledFor: "2026-06-15", status: "completed" });
      expect(await reasonsOf("c1")).toEqual([]);
      db.seed("workout_assignments/miss", { clientId: "c1", scheduledFor: "2026-06-16", status: "pending" });
      // #506 — the first load cached c1's numbers; the clientStatsDirty trigger
      // is what tells the next load the assignments changed.
      markStatsDirty("c1");
      expect(await reasonsOf("c1")).toEqual(["missedWorkouts"]);
    });

    it("overduePayment: the billing due date passed; due soon is not a reason", async () => {
      seedActive("late");
      seedActive("soon");
      for (const uid of ["late", "soon"]) {
        db.seed(`workout_assignments/${uid}-a`, { clientId: uid, scheduledFor: "2026-06-18" });
      }
      const plan = { name: "Mensual", kind: "monthly", amount: 1000, currency: "ARS", periodMonths: 1 };
      db.seed("client_billing/coach-a_late", { coachId: "coach-a", clientId: "late", planId: "p", plan, nextDueCivil: "2026-06-10" });
      db.seed("client_billing/coach-a_soon", { coachId: "coach-a", clientId: "soon", planId: "p", plan, nextDueCivil: "2026-06-18" });
      // Another coach's overdue billing of the same client is not this coach's to chase.
      db.seed("client_billing/coach-b_soon", { coachId: "coach-b", clientId: "soon", planId: "p", plan, nextDueCivil: "2026-01-01" });
      const rows = await listClientsForRoster();
      expect(rows.find((r) => r.uid === "late")!.needsAttentionReasons).toEqual(["overduePayment"]);
      expect(rows.find((r) => r.uid === "soon")!.needsAttentionReasons).toEqual([]);
    });

    it("#535: the row carries the billing state the card / list / sort show", async () => {
      for (const uid of ["late", "soon", "ok", "pack", "none"]) seedActive(uid);
      const plan = { name: "Mensual", kind: "monthly", amount: 1000, currency: "ARS", periodMonths: 1 };
      db.seed("client_billing/coach-a_late", { coachId: "coach-a", clientId: "late", planId: "p", plan, nextDueCivil: "2026-06-10" });
      db.seed("client_billing/coach-a_soon", { coachId: "coach-a", clientId: "soon", planId: "p", plan, nextDueCivil: "2026-06-18", reminderDaysBefore: 3 });
      db.seed("client_billing/coach-a_ok", { coachId: "coach-a", clientId: "ok", planId: "p", plan, nextDueCivil: "2026-07-17" });
      db.seed("client_billing/coach-a_pack", {
        coachId: "coach-a",
        clientId: "pack",
        planId: "k",
        plan: { name: "Pack 8", kind: "class_pack", amount: 1, currency: "ARS", classCount: 8 },
        classesRemaining: 3,
      });
      const rows = await listClientsForRoster();
      const billingOf = (uid: string) => rows.find((r) => r.uid === uid)!.billing;
      expect(billingOf("late")).toMatchObject({ state: "overdue", days: 7, classBased: false, planName: "Mensual", nextDueCivil: "2026-06-10" });
      expect(billingOf("soon")).toMatchObject({ state: "due_soon", days: 1, classBased: false, planName: "Mensual", nextDueCivil: "2026-06-18" });
      expect(billingOf("ok")).toMatchObject({ state: "up_to_date", days: 30 });
      expect(billingOf("pack")).toMatchObject({ state: "up_to_date", days: 3, classBased: true, planName: "Pack 8", nextDueCivil: null });
      // gc-fitness #1697 — the whole billing rides along so the row can open the «Aviso de pago».
      expect(billingOf("late")?.view).toMatchObject({ clientId: "late", planId: "p", nextDueCivil: "2026-06-10" });
      expect(billingOf("none")).toBeNull();
    });

    it("a failing billing read drops the reason, never the roster", async () => {
      seedActive("c1");
      db.seed("workout_assignments/a", { clientId: "c1", scheduledFor: "2026-06-18" });
      db.failQueryWhen((q) => q.collection === "client_billing");
      expect(await reasonsOf("c1")).toEqual([]);
    });

    it("unreadChat: the coach has unread messages from the client", async () => {
      seedActive("c1");
      db.seed("workout_assignments/a", { clientId: "c1", scheduledFor: "2026-06-18" });
      db.seed("chats/c1", { unreadCount: { "coach-a": 2 } });
      expect(await reasonsOf("c1")).toEqual(["unreadChat"]);
    });

    it("lists several reasons most urgent first", async () => {
      seedClient("c1");
      db.seed("chats/c1", { unreadCount: { "coach-a": 1 } });
      db.seed("workout_assignments/miss", { clientId: "c1", scheduledFor: "2026-06-12" });
      expect(await reasonsOf("c1")).toEqual(["inactive", "nothingAssigned", "missedWorkouts", "unreadChat"]);
    });
  });

  it("#484: a coach with 60 clients gets a row for EVERY client (no silent 50 cap)", async () => {
    for (let i = 0; i < 60; i += 1) seedClient(`u${String(i).padStart(2, "0")}`);
    db.seed("user_mirror/zzz@x.com", { coachId: "coach-a", email: "zzz@x.com" });
    // The alphabetically-last active client is the one the old cap dropped.
    db.seed("workout_logs/w-last", { clientId: "u59", startedAt: ago(HOUR) });
    const rows = await listClientsForRoster();
    expect(rows).toHaveLength(61);
    const uids = rows.map((r) => r.uid);
    expect(uids).toContain("u50");
    expect(uids).toContain("mirror:zzz@x.com");
    // Attention / KPIs are computed over all of them: 59 inactive, u59 active.
    expect(rows.filter((r) => r.needsAttentionReasons.includes("inactive"))).toHaveLength(59);
    expect(rows[0]).toMatchObject({ uid: "u59", lastActivityKind: "workout" });
    expect(rows[0].needsAttentionReasons).not.toContain("inactive");
  });

  it("#488: lastActivityKind names the surface that produced lastActivityAt", async () => {
    seedClient("w");
    seedClient("h");
    seedClient("p");
    db.seed("workout_logs/w1", { clientId: "w", startedAt: ago(4 * DAY) });
    db.seed("habit_logs/h-old", { clientId: "w", habitId: "x", civilDate: "2026-06-01", updatedAt: ago(10 * DAY) });
    seedHabitLog("hl1", "h", "hh", "2026-06-12", { updatedAt: ago(5 * DAY) });
    db.seed("progress_photos/ph1", { clientId: "p", createdAt: ago(6 * DAY) });
    const rows = await listClientsForRoster();
    const kind = (uid: string) => rows.find((r) => r.uid === uid)?.lastActivityKind;
    expect([kind("w"), kind("h"), kind("p")]).toEqual(["workout", "habit", "photo"]);
  });
});

// ───────────────────── #506 — client_stats cache ─────────────────────

describe("listClientsForRoster — client_stats cache (#506)", () => {
  /** The per-client source collections the slow path reads. */
  const SOURCES = ["habit_logs", "workout_logs", "workout_assignments", "habits", "progress_photos"];
  const sourceQueries = () => db.queries.filter((q) => SOURCES.includes(q.collection));
  const resetQueries = () => db.queries.splice(0, db.queries.length);

  function seedBusyClient(uid: string) {
    seedClient(uid);
    db.seed(`workout_logs/${uid}-w`, { clientId: uid, startedAt: ago(2 * DAY), trainerId: TRAINER.uid });
    db.seed(`workout_assignments/${uid}-a`, { clientId: uid, scheduledFor: "2026-06-15", status: "completed", trainerId: TRAINER.uid });
    db.seed(`workout_assignments/${uid}-b`, { clientId: uid, scheduledFor: "2026-06-16", status: "pending", trainerId: TRAINER.uid });
    seedHabit(`${uid}-h`, uid, { trainerId: TRAINER.uid });
    seedHabitLog(`${uid}-hl`, uid, `${uid}-h`, "2026-06-17", { loggedAt: ago(HOUR) });
  }

  it("the first load writes the computed numbers, keyed to coach + zone + civil day, with no dirtyAt", async () => {
    seedBusyClient("c1");
    const row = await rosterRow("c1");
    expect(db.writesTo("client_stats/")).toEqual([
      expect.objectContaining({ op: "set", path: "client_stats/c1", merge: true, via: "batch" }),
    ]);
    const stored = db.doc("client_stats/c1")!;
    expect(stored).toMatchObject({
      v: CLIENT_STATS_VERSION,
      clientId: "c1",
      coachId: TRAINER.uid,
      timezone: "UTC",
      civilDate: "2026-06-17",
      missedWorkoutsLast7Days: row.missedWorkoutsLast7Days,
      workoutsScheduledThisMonth: 2,
      workoutsCompletedThisMonth: 1,
      habitsCompletedThisWeek: 1,
      habitsScheduledThisWeek: 7,
      missedForAttention: 1,
    });
    expect((stored.computedAt as FakeTimestamp).toMillis()).toBe(NOW.getTime());
    expect((stored.lastHabitAt as FakeTimestamp).toMillis()).toBe(NOW.getTime() - HOUR);
    expect((stored.lastWorkoutAt as FakeTimestamp).toMillis()).toBe(NOW.getTime() - 2 * DAY);
    expect(stored.lastPhotoAt).toBeNull();
    expect(stored).not.toHaveProperty("dirtyAt");
  });

  it("a second load with nothing changed reads NO per-client source and returns the same rows", async () => {
    seedBusyClient("c1");
    seedBusyClient("c2");
    const first = await listClientsForRoster();
    resetQueries();
    const writesBefore = db.writes.length;
    const second = await listClientsForRoster();
    expect(second).toEqual(first);
    expect(sourceQueries()).toEqual([]);
    expect(db.queries.filter((q) => q.collection === "client_stats")).toHaveLength(1);
    expect(db.writes.length).toBe(writesBefore);
  });

  it("a trigger's dirtyAt (≥ computedAt) recomputes ONLY that client", async () => {
    seedBusyClient("c1");
    seedBusyClient("c2");
    await listClientsForRoster();
    db.seed("habit_logs/c2-new", { clientId: "c2", habitId: "c2-h", civilDate: "2026-06-16", value: true });
    markStatsDirty("c2");
    resetQueries();
    const rows = await listClientsForRoster();
    const clientIdsRead = new Set(
      sourceQueries().map((q) => q.filters.find((f) => f.field === "clientId")?.value),
    );
    expect([...clientIdsRead]).toEqual(["c2"]);
    expect(rows.find((r) => r.uid === "c2")?.habitsCompletedThisWeek).toBe(2);
  });

  it("a dirtyAt OLDER than computedAt (the load already saw that write) keeps the cache", async () => {
    seedBusyClient("c1");
    await listClientsForRoster();
    markStatsDirty("c1", NOW.getTime() - 1);
    resetQueries();
    await listClientsForRoster();
    expect(sourceQueries()).toEqual([]);
  });

  it.each([
    ["another coach's numbers", { coachId: "coach-z" }],
    ["another timezone", { timezone: "America/New_York" }],
    ["another civil day", { civilDate: "2026-06-16" }],
    ["an older version", { v: 0 }],
    ["older than the max age", { computedAt: FakeTimestamp.fromMillis(NOW.getTime() - 2 * HOUR) }],
    ["no computedAt", { computedAt: null }],
  ])("recomputes a cached doc with %s", async (_label, patch) => {
    seedBusyClient("c1");
    await listClientsForRoster();
    db.seed("client_stats/c1", { ...db.doc("client_stats/c1")!, ...patch });
    resetQueries();
    await listClientsForRoster();
    expect(sourceQueries().length).toBeGreaterThan(0);
    // …and rewrites it for this coach / zone / day.
    expect(db.doc("client_stats/c1")).toMatchObject({
      v: CLIENT_STATS_VERSION,
      coachId: TRAINER.uid,
      timezone: "UTC",
      civilDate: "2026-06-17",
    });
  });

  it("the client's NEXT civil day recomputes (the 7-day and month windows move)", async () => {
    seedBusyClient("c1");
    await listClientsForRoster();
    jest.setSystemTime(new Date("2026-06-18T00:30:00Z"));
    resetQueries();
    await listClientsForRoster();
    expect(sourceQueries().length).toBeGreaterThan(0);
    expect(db.doc("client_stats/c1")?.civilDate).toBe("2026-06-18");
  });

  it("a stamp that lands while the load computes survives the write-back (merge) and keeps the doc dirty", async () => {
    seedBusyClient("c1");
    db.seed("client_stats/c1", {
      v: CLIENT_STATS_VERSION,
      clientId: "c1",
      coachId: TRAINER.uid,
      timezone: "UTC",
      civilDate: "2026-06-17",
      computedAt: FakeTimestamp.fromMillis(NOW.getTime() - HOUR),
      // stamped at NOW = the next load's computedAt → still dirty after it writes
      dirtyAt: FakeTimestamp.fromMillis(NOW.getTime()),
    });
    await listClientsForRoster();
    expect((db.doc("client_stats/c1")!.dirtyAt as FakeTimestamp).toMillis()).toBe(NOW.getTime());
    resetQueries();
    await listClientsForRoster();
    expect(sourceQueries().length).toBeGreaterThan(0);
  });

  it("«inactive» runs on the live clock over the cached last-activity instants", async () => {
    seedClient("c1");
    db.seed("workout_logs/w", { clientId: "c1", startedAt: ago(71 * HOUR + 30 * 60 * 1000) });
    expect((await rosterRow("c1")).needsAttentionReasons).not.toContain("inactive");
    jest.setSystemTime(new Date(NOW.getTime() + HOUR)); // same day, cache still fresh
    resetQueries();
    expect((await rosterRow("c1")).needsAttentionReasons).toContain("inactive");
    expect(sourceQueries()).toEqual([]);
  });

  it("unread chat is read live even on a cache hit", async () => {
    seedClient("c1");
    await listClientsForRoster();
    db.seed("chats/c1", { unreadCount: { [TRAINER.uid]: 3 } });
    expect((await rosterRow("c1")).unreadChatCount).toBe(3);
  });

  it("a failing client_stats read degrades to the live fan-out, never a broken roster", async () => {
    seedBusyClient("c1");
    db.failQueryWhen((q) => q.collection === "client_stats");
    const row = await rosterRow("c1");
    expect(row.workoutsScheduledThisMonth).toBe(2);
    expect(sourceQueries().length).toBeGreaterThan(0);
  });

  it("a pending (mirror) client reads nothing per client and writes no stats doc", async () => {
    db.seed("user_mirror/p@x.com", { coachId: "coach-a", email: "p@x.com" });
    await listClientsForRoster();
    expect(sourceQueries()).toEqual([]);
    expect(db.queries.filter((q) => q.collection === "chats")).toEqual([]);
    expect(db.writesTo("client_stats/")).toEqual([]);
  });
});
