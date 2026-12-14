// collections.ts
// TypeScript twin of GCFitnessCore Collections.swift.
//
// SAME-SOURCE-OF-TRUTH CONTRACT (Pitfall 7 from 04-RESEARCH.md):
//   Any rename here MUST be matched in:
//     gc-fitness/Packages/GCFitnessCore/Sources/GCFitnessCore/Schema/Collections.swift
//   in the SAME commit. SchemaTests (Swift) + collections.test.ts (TS)
//   both lock the literal string values so neither side can drift silently.
//
// Naming convention: TypeScript keys are camelCase, but the string values
// themselves are snake_case to match the Firestore document path conventions
// locked in research/ARCHITECTURE.md section D. Do NOT change a value without
// renaming the underlying Firestore collection (which requires a data
// migration).
//
// Scope (as of P08-04):
//   `exercises`              — carried over from P03-02
//   `workoutTemplates`       — added in P04-01
//   `workoutAssignments`     — added in P04-01
//   `workoutLogs`            — added in P05-01
//   `habits`                 — added in P06-01
//   `habitLogs`              — added in P06-01
//   `chats`                  — NEW, this plan (P08-04 — paired with Swift twin shipped P01-01)
//   `messages`               — NEW, this plan (P08-04 — paired with Swift twin shipped P01-01)
//   `progressPhotos`         — client progress-photo metadata
//   `clientNotes`            — trainer-private notes per client
//
// Future entries (`fcmTokens`, etc.) live in the Swift source today and will
// be added here when the corresponding backoffice / Server-Action surfaces
// ship. Same-commit invariant (Pitfall 7 — 9th reuse): chats + messages
// constants land alongside `chat-schema.ts` + `chat-server-actions.ts` in
// P08-04.

/**
 * Locked Firestore collection-name constants for the backoffice surface.
 *
 * Always reach for these constants rather than typing a literal string —
 * a typo on either the Swift or the TS side would silently split writes
 * and reads across phantom collections (Pitfall 7).
 *
 * Example:
 * ```ts
 * import { FirestoreCollections } from "@/lib/gc-fitness/collections";
 * const ref = db.collection(FirestoreCollections.workoutTemplates);
 * ```
 */
export const FirestoreCollections = {
  /** Top-level users collection. Documents are keyed by Firebase Auth UID. */
  users: "users",

  /** Pre-created client placeholders keyed by lowercased email. */
  userMirror: "user_mirror",

  /** Exercise library — name, muscle groups, GIF URL, equipment. */
  exercises: "exercises",

  /** Workout templates authored by trainers (push/pull/legs style, reusable). */
  workoutTemplates: "workout_templates",

  /** A workout template assigned to a specific client with a schedule. */
  workoutAssignments: "workout_assignments",

  /**
   * Per-workout-session log written by the client iOS surface. Carries the
   * flat `sets[]` array + denormalized templateSnapshot at start-time.
   * Schema doc: `.planning/schemas/workout-logs.md`. Iframe / backoffice
   * read-side ships in P11; the iOS surface is the sole writer in P5.
   */
  workoutLogs: "workout_logs",

  /**
   * Trainer-authored habit assignments. One doc per (client, habit) pair.
   * Schema doc: `.planning/schemas/habits.md`. Lands in P06-01.
   */
  habits: "habits",

  /**
   * Reusable habit definitions. Global templates are seeded/read-only;
   * trainer templates are copied into /habits when assigned to clients.
   */
  habitTemplates: "habit_templates",

  /**
   * Per-client-per-day habit check-in log. Composite doc ID
   * `${habitId}_${civilDate}` for idempotent re-tap.
   * Schema doc: `.planning/schemas/habit-logs.md`. Lands in P06-01.
   */
  habitLogs: "habit_logs",

  /**
   * Per-trainer hidden-set for GLOBAL habit templates (backlog B5). Doc id =
   * trainer uid; shape `{ hiddenIds: string[], updatedAt }`. Global templates
   * are shared + read-only, so a trainer "hides" one from their own Biblioteca
   * by adding its id here (the shared doc is never mutated). `listHabitTemplates`
   * filters out global templates whose id is in this set. Owner-scoped rule:
   * only the trainer whose uid is the doc id can read/write it.
   */
  habitTemplateHidden: "habit_template_hidden",

  /**
   * Per-trainer favorites (#297). Doc id = trainer uid; shape
   * `{ exerciseIds: string[], workoutTemplateIds: string[],
   * habitTemplateIds: string[], updatedAt }`. A coach stars exercises, workout
   * templates, and habit templates so they sort first / can be filtered to in
   * every authoring list & search, and so the workout generator prefers them.
   * One read fetches all of a coach's favorites. Owner-scoped rule: only the
   * trainer whose uid is the doc id can read/write it (mirrors
   * `habitTemplateHidden`).
   */
  coachFavorites: "coach_favorites",

  /**
   * Coach-authored short/medium/long-term goals visible to clients.
   */
  clientGoals: "client_goals",

  /**
   * 1:1 coach↔client chat metadata. Doc id = clientId (deterministic).
   * Reads / messages-subcollection writes governed by P08-01 rules;
   * parent-doc writes forbidden client-side (Cloud Function onMessageCreated
   * owns denorm — Pitfall 22). Added in P08-04 (paired with the Swift
   * twin which has shipped since P01-01).
   */
  chats: "chats",

  /**
   * Subcollection name for chat messages — accessed via
   * `chats/{chatId}/messages/{messageId}`. Added in P08-04.
   */
  messages: "messages",

  /**
   * Client-uploaded progress photo metadata. Binary objects live in Cloud
   * Storage under `progress_photos/{clientId}/...`; Firestore stores the
   * coach/client linkage plus caption/timestamp metadata for dashboard views.
   */
  progressPhotos: "progress_photos",

  /**
   * Trainer-private per-client notes. Clients cannot read this collection;
   * the deterministic doc id is `${coachId}_${clientId}`.
   */
  clientNotes: "client_notes",

  /**
   * Corvo coach allowlist managed from the admin backoffice.
   * Doc id: normalized lowercase email.
   */
  coachAllowlist: "coach_allowlist",

  /**
   * Immutable operator audit trail for admin actions (dry-run + execute).
   */
  adminOperations: "admin_operations",

  /**
   * Coach's private per-client per-exercise note (backoffice-live-workout #7).
   * Deterministic doc id `${trainerId}_${clientId}_${exerciseId}`. Written
   * EXCLUSIVELY by the backoffice via the Admin SDK (the firestore.rules block
   * denies all client-SDK writes); read by trainer-of-record + the assigned
   * client (deferred iOS surfacing). The Swift twin constant is added when the
   * iOS read surface ships (same lag pattern as `workoutLogs`, which reached
   * this TS twin in P11 long after Collections.swift).
   */
  clientExerciseNotes: "client_exercise_notes",

  /**
   * Per-user profile change events. One doc per identity update so recent
   * activity can surface name / photo / birthday changes from the apps and
   * backoffice.
   */
  profileEvents: "profile_events",

  /**
   * Global, single-document mobile app configuration (`/app_config/mobile`).
   * Holds the per-platform minimum supported build + store URLs that drive the
   * iOS/Android force-update gate. Written EXCLUSIVELY by this backoffice via
   * the Admin SDK (firestore.rules denies every client-SDK write); read
   * publicly by the apps so the gate works before sign-in. Swift twin:
   * `FirestoreCollections.appConfig` (same-commit invariant, Pitfall 7).
   */
  appConfig: "app_config",

  /**
   * Immutable Firestore-mutation audit trail (issue #312, PR2). One entry per
   * create/update/delete on a monitored high-risk collection, written
   * EXCLUSIVELY by the `onAuditableWrite` Cloud Functions (one onDocumentWritten
   * trigger per monitored collection) via the Admin SDK. Captures the mutations
   * the app-level `coach_activity` / `admin_operations` trails miss (raw console
   * edits, maintenance-script writes, direct mobile-client writes). Read ONLY by
   * the backoffice monitoring dashboard via the Admin SDK; firestore.rules denies
   * all client access. No Swift twin — the iOS/watch surfaces never touch it (the
   * functions repo uses a local `AUDIT_LOG_COLLECTION` string), same backoffice/
   * server-only status as `adminOperations` / `coachAllowlist`.
   */
  auditLog: "audit_log",

  // ── Nutrition (#908 / #913) ──────────────────────────────────────────────
  // Four collections, no new query shape: every read is a doc get by
  // deterministic ID or a `clientId` equality plus a civil-date range — the
  // same shapes habits and assignments already use. Canonical field tables:
  // `gc-fitness/.planning/schemas/nutrition.md`.

  /**
   * Reusable meal library. `ownerId: null` = standard: Admin-SDK seeded,
   * duplicated rather than edited in place (the #163 precedent for standard
   * workout templates).
   */
  nutritionMeals: "nutrition_meals",

  /** Reusable nutrition plan: daily targets + meals, assignable to many clients. */
  nutritionTemplates: "nutrition_templates",

  /**
   * ONE PHASE of a client's nutrition — `startsOn` / `endsOn?`, with the library
   * meals frozen in. Never two active on the same civil day; the invariant is
   * held by `nutritionPlanOverlapEdits`, not by the rule layer.
   */
  nutritionPlans: "nutrition_plans",

  /**
   * One doc per client-day, keyed `${clientId}_${civilDate}`. Carries the
   * per-meal status and the FROZEN `targetsSnapshot` — the past is never re-read
   * against a later phase's targets.
   */
  nutritionLogs: "nutrition_logs",

  // ── Social layer (gc-fitness #1037) — read by the moderation queue only ──
  //
  // The backoffice never writes these through rules: every mutation here is an
  // Admin SDK write from `moderation-actions.ts`, and the apps' rules deny the
  // same writes from a client (`suspended` is outside the profile whitelist,
  // `hidden` cannot be created true nor updated at all).

  /** Public identity of a user — `suspended` is what moderation flips. */
  socialProfiles: "social_profiles",
  /** Feed card projection of a published routine — `hidden` is what moderation flips. */
  publicRoutines: "public_routines",
  /** Comments on a public routine — `hidden` is what moderation flips. */
  routineComments: "routine_comments",
  /** Challenges between friends (SV2-9, #1189) — `hidden` is what moderation flips. */
  socialChallenges: "social_challenges",
  /** DM threads; messages live in `dm_threads/{id}/messages/{id}`. */
  dmThreads: "dm_threads",
  /**
   * The moderation queue (S10, #1050). Written by the `reportContent` callable,
   * read and resolved ONLY here. `allow read, write: if false` for every client.
   */
  socialReports: "social_reports",

  // ── Pagos y cobros (gc-fitness #1540) ────────────────────────────────────
  // Todo manual: el coach registra lo que cobró; no se procesa dinero. El alumno
  // no lee ninguna de las tres (reglas). Spec común: `1540-SPEC` (campos/enums).

  /** Biblioteca de planes del coach (`coachId`, `archived`; no se borran). */
  coachPaymentPlans: "coach_payment_plans",
  /** Plan vigente de un alumno con un coach. Doc id `${coachId}_${clientId}`. */
  clientBilling: "client_billing",
  /** Un pago registrado. Se anula (`voidedAt`), nunca se borra. */
  clientPayments: "client_payments",

  /**
   * #506 — per-client roster stats cache (doc id = clientId). Written by the
   * backoffice roster (Admin SDK) when it computes a row; Cloud Functions
   * `clientStatsDirty*` stamp `dirtyAt` when a source doc changes. Server-written
   * only; the client and its coach may read it. See `client-stats.ts`.
   */
  clientStats: "client_stats",

  /**
   * gc-fitness#1765 — one doc per CLIENT-SIDE failure the apps report (a sign-in that
   * died before Firebase, a provisioning call that never answered, a finalize that
   * threw): `{ uid, platform, flow, code, appVersion, build?, occurredAt, at }`, TTL 30 d.
   * Written by iOS + Android; read by the health dashboard (`health/client-events.ts`).
   */
  clientEvents: "client_events",

  // ── CRM de coaches (golden-crow-website#584, épica #580) ─────────────────
  // Sólo admin, sólo backoffice (Admin SDK): las apps nunca leen ni escriben estas
  // dos. Campos en `coach-crm-model.ts`; reglas en gc-fitness (`allow read, write:
  // if isAdmin()` para el doc y su subcolección, denegado para todo lo demás).

  /** Un coach prospecto (lead) por doc; id automático. */
  coachCrmLeads: "coach_crm_leads",
  /** Subcolección `coach_crm_leads/{id}/activities/{id}`: la línea de tiempo del lead. */
  coachCrmActivities: "activities",

  // ── Facturación de coaches (golden-crow-website#586, gc-fitness #1812) ───
  // `{coachId}_{YYYY-MM}`. Los números los escribe la function `computeCoachBilling`
  // (gc-fitness); `status` / `paidAt` / `note` el admin desde
  // `/gc-fitness/admin/billing`. Reglas: sólo claim `admin`. Campos en
  // `coach-billing-model.ts`.
  coachBillingMonths: "coach_billing_months",

  // ── Cupo de clientes por coach (golden-crow-website#650) ─────────────────
  // `coach_plans/{coachId}` `{ maxClients, updatedAt, updatedBy, note? }`. Sin doc =
  // 3 clientes (los gratis de precios v2, #649). Escribe sólo admin (claim) desde
  // `/gc-fitness/admin/billing?tab=coaches`; lee el propio coach o admin. Campos y
  // conteo en `coach-plans-model.ts`.
  coachPlans: "coach_plans",
} as const;

/**
 * Type alias for the literal string-union of collection values.
 * Useful when a function needs to take "any collection name" without
 * widening to `string`.
 */
export type FirestoreCollectionName =
  (typeof FirestoreCollections)[keyof typeof FirestoreCollections];
