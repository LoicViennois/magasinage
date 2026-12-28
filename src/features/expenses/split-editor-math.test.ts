import { describe, expect, it } from "vitest";
import {
  amountsToPercentages,
  editSplitAmount,
  editSplitPercentage,
  percentagesToAmountInputs,
  resolvePercentagesForUnitSwitch,
  setEqualSplit,
  syncAmountsToTotal,
  toggleAmountMember,
  toggleSplitMember,
  wholePercentages,
} from "./split-editor-math";
import type { SplitEditorState } from "./split-editor-math";

const FIVE = ["a", "b", "c", "d", "e"];

function makeEqual(ids: ReadonlyArray<string>): SplitEditorState {
  return setEqualSplit(ids, new Set(ids), "fr");
}

describe("unified split editor math", () => {
  it("unchecking a member sets it to 0 and redistributes 100% across remaining members", () => {
    const initial = makeEqual(FIVE);
    expect(initial.pctInputs).toEqual({
      a: "20",
      b: "20",
      c: "20",
      d: "20",
      e: "20",
    });

    const afterUncheck = toggleSplitMember(initial, FIVE, "e", false, "fr");
    expect([...afterUncheck.includedIds]).toEqual(["a", "b", "c", "d"]);
    expect(afterUncheck.pctInputs).toEqual({
      a: "25",
      b: "25",
      c: "25",
      d: "25",
      e: "0",
    });

    const afterUncheck2 = toggleSplitMember(
      afterUncheck,
      FIVE,
      "d",
      false,
      "fr",
    );
    expect(afterUncheck2.pctInputs).toEqual({
      a: "33,34",
      b: "33,33",
      c: "33,33",
      d: "0",
      e: "0",
    });

    // Re-checking restores equal distribution across included members.
    const afterRecheck = toggleSplitMember(
      afterUncheck2,
      FIVE,
      "d",
      true,
      "fr",
    );
    expect(afterRecheck.pctInputs).toEqual({
      a: "25",
      b: "25",
      c: "25",
      d: "25",
      e: "0",
    });
  });

  it("editing one percentage recalculates only untouched checked members", () => {
    const initial = makeEqual(FIVE);

    // Edit A to 40%: remaining 60% splits evenly among B, C, D, E (15% each).
    const step1 = editSplitPercentage(initial, FIVE, "a", "40", "fr");
    expect(step1.pctInputs).toEqual({
      a: "40",
      b: "15",
      c: "15",
      d: "15",
      e: "15",
    });
    expect([...step1.manualIds]).toEqual(["a"]);

    // Edit B to 30%: A stays 40% (manual), remaining 30% splits among C, D, E (10% each).
    const step2 = editSplitPercentage(step1, FIVE, "b", "30", "fr");
    expect(step2.pctInputs).toEqual({
      a: "40",
      b: "30",
      c: "10",
      d: "10",
      e: "10",
    });
    expect([...step2.manualIds]).toEqual(["a", "b"]);

    // Unchecking E keeps A (40%) and B (30%) intact and splits remaining 30% between C and D (15% each).
    const step3 = toggleSplitMember(step2, FIVE, "e", false, "fr");
    expect(step3.pctInputs).toEqual({
      a: "40",
      b: "30",
      c: "15",
      d: "15",
      e: "0",
    });
  });

  it("does not overwrite already-manual members when all checked members are manual", () => {
    const initial = makeEqual(["a", "b"]);
    const step1 = editSplitPercentage(initial, ["a", "b"], "a", "60", "fr");
    expect(step1.pctInputs).toEqual({ a: "60", b: "40" });

    // Editing B does not overwrite manually-edited A.
    const step2 = editSplitPercentage(step1, ["a", "b"], "b", "30", "fr");
    expect(step2.pctInputs).toEqual({ a: "60", b: "30" });
  });

  it("redistributes evenly to 100% if unchecking leaves only manually-edited members", () => {
    const initial = makeEqual(["a", "b", "c"]);
    const step1 = editSplitPercentage(
      initial,
      ["a", "b", "c"],
      "a",
      "50",
      "fr",
    );
    const step2 = editSplitPercentage(step1, ["a", "b", "c"], "b", "30", "fr");
    // Unchecking C leaves only manual A and B (50 + 30 != 100) -> redistribute 100% between A and B.
    const step3 = toggleSplitMember(step2, ["a", "b", "c"], "c", false, "fr");
    expect(step3.pctInputs).toEqual({ a: "50", b: "50", c: "0" });
    expect(step3.manualIds.size).toBe(0);
  });

  it("supports amount mode with smart redistribution and total sync", () => {
    const initial = setEqualSplit(
      ["a", "b", "c"],
      new Set(["a", "b", "c"]),
      "fr",
      "amount",
      3000,
    );
    expect(initial.pctInputs).toEqual({
      a: "10,00",
      b: "10,00",
      c: "10,00",
    });

    // Edit A to 20,00 -> B and C auto-recalculate to 5,00 each.
    const step1 = editSplitAmount(
      initial,
      ["a", "b", "c"],
      "a",
      "20,00",
      3000,
      "fr",
    );
    expect(step1.pctInputs).toEqual({
      a: "20,00",
      b: "5,00",
      c: "5,00",
    });
    expect([...step1.manualIds]).toEqual(["a"]);

    // Unchecking C keeps manual A (20,00) and gives remaining 10,00 to B.
    const step2 = toggleAmountMember(
      step1,
      ["a", "b", "c"],
      "c",
      false,
      3000,
      "fr",
    );
    expect(step2.pctInputs).toEqual({
      a: "20,00",
      b: "10,00",
      c: "0,00",
    });

    // Updating total to 40,00 keeps manual A (20,00) and updates auto B to 20,00.
    const synced = syncAmountsToTotal(step2, ["a", "b", "c"], 4000, "fr");
    expect(synced.pctInputs).toEqual({
      a: "20,00",
      b: "20,00",
      c: "0,00",
    });

    expect(
      amountsToPercentages(
        ["a", "b", "c"],
        synced.includedIds,
        synced.pctInputs,
      ),
    ).toEqual([
      { userId: "a", percentage: 50 },
      { userId: "b", percentage: 50 },
      { userId: "c", percentage: 0 },
    ]);

    expect(
      percentagesToAmountInputs(
        ["a", "b"],
        new Set(["a", "b"]),
        [
          { userId: "a", percentage: 60 },
          { userId: "b", percentage: 40 },
        ],
        10000,
        "fr",
      ),
    ).toEqual({ a: "60,00", b: "40,00" });
  });

  it("preserves shares when switching to amount mode with empty total and back to percentage", () => {
    const ids = ["a", "b", "c"];
    const included = new Set(ids);

    // Equal split -> amount mode with null total -> all amounts are "0,00".
    const equalPcts = [
      { userId: "a", percentage: 33.34 },
      { userId: "b", percentage: 33.33 },
      { userId: "c", percentage: 33.33 },
    ];
    const zeroAmounts = percentagesToAmountInputs(
      ids,
      included,
      equalPcts,
      null,
      "fr",
    );
    expect(zeroAmounts).toEqual({ a: "0,00", b: "0,00", c: "0,00" });

    // Raw amountsToPercentages is 0, so resolvePercentagesForUnitSwitch restores equalPcts.
    const rawFromZero = amountsToPercentages(ids, included, zeroAmounts);
    const restoredEqual = resolvePercentagesForUnitSwitch(
      ids,
      included,
      rawFromZero,
      equalPcts,
    );
    expect(restoredEqual).toEqual(equalPcts);

    // Custom 60/40 split -> amount mode with null total -> back to percentage keeps 60/40.
    const customPcts = [
      { userId: "a", percentage: 60 },
      { userId: "b", percentage: 40 },
    ];
    const restoredCustom = resolvePercentagesForUnitSwitch(
      ["a", "b"],
      new Set(["a", "b"]),
      [
        { userId: "a", percentage: 0 },
        { userId: "b", percentage: 0 },
      ],
      customPcts,
    );
    expect(restoredCustom).toEqual(customPcts);

    // Unchecking a member while in zero-amount mode re-normalizes remaining fallback shares.
    const afterUncheck = resolvePercentagesForUnitSwitch(
      ids,
      new Set(["a", "b"]),
      [
        { userId: "a", percentage: 0 },
        { userId: "b", percentage: 0 },
        { userId: "c", percentage: 0 },
      ],
      equalPcts,
    );
    expect(afterUncheck).toEqual([
      { userId: "a", percentage: 50 },
      { userId: "b", percentage: 50 },
      { userId: "c", percentage: 0 },
    ]);
  });

  it("preserves proportional percentages when syncing amounts after switching from % to €", () => {
    const ids = ["a", "b", "c", "d"];
    const preserved = [
      { userId: "a", percentage: 40 },
      { userId: "b", percentage: 30 },
      { userId: "c", percentage: 20 },
      { userId: "d", percentage: 10 },
    ];
    const initial: SplitEditorState = {
      includedIds: new Set(ids),
      manualIds: new Set(),
      pctInputs: percentagesToAmountInputs(
        ids,
        new Set(ids),
        preserved,
        10000,
        "fr",
      ),
    };

    const synced = syncAmountsToTotal(initial, ids, 10000, "fr", preserved);
    expect(synced.pctInputs).toEqual({
      a: "40,00",
      b: "30,00",
      c: "20,00",
      d: "10,00",
    });

    const rescaled = syncAmountsToTotal(synced, ids, 20000, "fr", preserved);
    expect(rescaled.pctInputs).toEqual({
      a: "80,00",
      b: "60,00",
      c: "40,00",
      d: "20,00",
    });

    // Once a member is manually edited, manual amount stays fixed and auto members share the rest.
    const edited = editSplitAmount(synced, ids, "a", "50", 10000, "fr");
    const afterTotalChange = syncAmountsToTotal(
      edited,
      ids,
      11000,
      "fr",
      preserved,
    );
    expect(afterTotalChange.pctInputs).toEqual({
      a: "50",
      b: "20,00",
      c: "20,00",
      d: "20,00",
    });

    // Manual flag preserved from % mode while total was empty still distributes
    // proportionally across multi-digit typing (e.g. "8" then "82") until a € field is edited.
    const zeroWithManual: SplitEditorState = {
      includedIds: new Set(ids),
      manualIds: new Set(["a"]),
      pctInputs: { a: "0,00", b: "0,00", c: "0,00", d: "0,00" },
    };
    const manualPreserved = [
      { userId: "a", percentage: 70 },
      { userId: "b", percentage: 10 },
      { userId: "c", percentage: 10 },
      { userId: "d", percentage: 10 },
    ];
    const afterFirstDigit = syncAmountsToTotal(
      zeroWithManual,
      ids,
      800,
      "fr",
      manualPreserved,
      true,
    );
    expect(afterFirstDigit.pctInputs).toEqual({
      a: "5,60",
      b: "0,80",
      c: "0,80",
      d: "0,80",
    });
    const afterSecondDigit = syncAmountsToTotal(
      afterFirstDigit,
      ids,
      8200,
      "fr",
      manualPreserved,
      true,
    );
    expect(afterSecondDigit.pctInputs).toEqual({
      a: "57,40",
      b: "8,20",
      c: "8,20",
      d: "8,20",
    });
    expect(afterSecondDigit.manualIds.has("a")).toBe(true);
  });
});

describe("whole percentages", () => {
  it("rounds to units while keeping the total", () => {
    expect(wholePercentages([33.34, 33.33, 33.33])).toEqual([34, 33, 33]);
    expect(wholePercentages([75.01, 24.99])).toEqual([75, 25]);
    expect(wholePercentages([12.35, 87.65, 0])).toEqual([12, 88, 0]);
    expect(wholePercentages([33.33, 33.33])).toEqual([34, 33]);
  });

  it("shares what typed percentages leave in whole numbers", () => {
    const ids = ["a", "b", "c"];
    const edited = editSplitPercentage(makeEqual(ids), ids, "a", "33", "fr");
    expect(edited.pctInputs).toEqual({ a: "33", b: "34", c: "33" });
  });
});
