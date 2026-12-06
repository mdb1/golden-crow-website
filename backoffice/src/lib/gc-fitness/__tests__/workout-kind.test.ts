// workout-kind.test.ts — gc-fitness#1734 (D1/D2): the tolerant decoder, the three predicates
// and the one writer rule ("never write strength").

import {
  countedAssignments,
  countedLogs,
  isMobilityAssignment,
  isMobilityLog,
  isMobilityTemplate,
  kindWireFields,
  mobilityLogs,
  parseWorkoutKind,
  WORKOUT_KINDS,
} from "../workout-kind";

describe("parseWorkoutKind", () => {
  it("knows exactly the two wire values", () => {
    expect(WORKOUT_KINDS).toEqual(["strength", "mobility"]);
    expect(parseWorkoutKind("mobility")).toBe("mobility");
    expect(parseWorkoutKind("strength")).toBe("strength");
  });

  it("absent / unknown / mistyped → strength (thousands of old docs never get migrated)", () => {
    expect(parseWorkoutKind(undefined)).toBe("strength");
    expect(parseWorkoutKind(null)).toBe("strength");
    expect(parseWorkoutKind("yoga")).toBe("strength");
    expect(parseWorkoutKind("Mobility")).toBe("strength");
    expect(parseWorkoutKind(1)).toBe("strength");
    expect(parseWorkoutKind({ kind: "mobility" })).toBe("strength");
  });
});

describe("predicates", () => {
  it("isMobilityTemplate reads the top-level kind", () => {
    expect(isMobilityTemplate({ kind: "mobility" })).toBe(true);
    expect(isMobilityTemplate({ kind: "strength" })).toBe(false);
    expect(isMobilityTemplate({})).toBe(false);
    expect(isMobilityTemplate(null)).toBe(false);
    // The snapshot shape does NOT make a template mobility.
    expect(isMobilityTemplate({ templateSnapshot: { kind: "mobility" } })).toBe(false);
  });

  it("isMobilityAssignment reads the frozen templateSnapshot.kind only", () => {
    expect(isMobilityAssignment({ templateSnapshot: { kind: "mobility" } })).toBe(true);
    expect(isMobilityAssignment({ templateSnapshot: { name: "Legs" } })).toBe(false);
    expect(isMobilityAssignment({ templateSnapshot: null })).toBe(false);
    expect(isMobilityAssignment({ templateSnapshot: "oops" })).toBe(false);
    expect(isMobilityAssignment({})).toBe(false);
    // A stray top-level kind on an assignment is not part of the contract.
    expect(isMobilityAssignment({ kind: "mobility" })).toBe(false);
  });

  it("isMobilityLog: top-level kind wins, then templateSnapshot.kind", () => {
    expect(isMobilityLog({ kind: "mobility" })).toBe(true);
    expect(isMobilityLog({ templateSnapshot: { kind: "mobility" } })).toBe(true);
    expect(isMobilityLog({ kind: "mobility", templateSnapshot: { kind: "strength" } })).toBe(true);
    // An explicit top-level strength is authoritative even over a mobility snapshot.
    expect(isMobilityLog({ kind: "strength", templateSnapshot: { kind: "mobility" } })).toBe(false);
    expect(isMobilityLog({ status: "completed", sets: [] })).toBe(false);
    expect(isMobilityLog(undefined)).toBe(false);
  });
});

describe("kindWireFields — never write strength", () => {
  it("omits the key for strength and for anything that decodes to strength", () => {
    expect(kindWireFields("strength")).toEqual({});
    expect(kindWireFields(undefined)).toEqual({});
    expect(kindWireFields("whatever")).toEqual({});
    expect("kind" in kindWireFields("strength")).toBe(false);
  });

  it("writes exactly `kind: \"mobility\"` for mobility", () => {
    expect(kindWireFields("mobility")).toEqual({ kind: "mobility" });
  });
});

describe("policy filters (twin of WorkoutKindPolicy)", () => {
  const strengthLog = { id: "s", status: "completed" };
  const mobilityLog = { id: "m", kind: "mobility", status: "completed" };
  const snapshotMobilityLog = { id: "sm", templateSnapshot: { kind: "mobility" } };

  it("countedLogs drops every mobility log and keeps the order", () => {
    expect(countedLogs([mobilityLog, strengthLog, snapshotMobilityLog])).toEqual([strengthLog]);
  });

  it("mobilityLogs is the complement", () => {
    expect(mobilityLogs([mobilityLog, strengthLog, snapshotMobilityLog])).toEqual([
      mobilityLog,
      snapshotMobilityLog,
    ]);
  });

  it("countedAssignments drops assignments frozen as mobility", () => {
    const a = { id: "a", templateSnapshot: { name: "Legs" } };
    const b = { id: "b", templateSnapshot: { name: "Hips", kind: "mobility" } };
    expect(countedAssignments([a, b])).toEqual([a]);
  });
});
