// month-calendar-palette.test.ts — gc-fitness#1734 (D7): a MOBILITY chip has its own tint while
// pending; terminal states keep the status colour (done is done, missed is missed).

import { MOBILITY_CHIP_PALETTE, STATUS_PALETTE, workoutChipClass } from "../schedule/month-calendar/palette";

describe("workoutChipClass", () => {
  it("strength keeps the neutral scheduled card and the status palette", () => {
    expect(workoutChipClass("scheduled")).toBe("border-border bg-card text-foreground");
    expect(workoutChipClass("scheduled", "strength")).toBe("border-border bg-card text-foreground");
    expect(workoutChipClass("completed", "strength")).toBe(STATUS_PALETTE.completed);
    expect(workoutChipClass("missed")).toBe(STATUS_PALETTE.missed);
  });

  it("mobility: own tint while pending / started, status colour once terminal", () => {
    expect(workoutChipClass("scheduled", "mobility")).toBe(MOBILITY_CHIP_PALETTE.scheduled);
    expect(workoutChipClass("started", "mobility")).toBe(MOBILITY_CHIP_PALETTE.scheduled);
    expect(workoutChipClass("completed", "mobility")).toBe(STATUS_PALETTE.completed);
    expect(workoutChipClass("missed", "mobility")).toBe(STATUS_PALETTE.missed);
    expect(MOBILITY_CHIP_PALETTE.scheduled).not.toBe("border-border bg-card text-foreground");
  });
});
