/**
 * The steps of one review sitting, in the order a reader takes them.
 *
 * The range is first read with the rest of the page blurred, and recited
 * from memory as many times as the plan asks; then it is hidden and recorded,
 * and last it comes back, blurred again, beside the reader's own recitation so
 * the mistakes show. The order lives here as data: the bar shows one step at a
 * time, and a test can read the same answer the screen does.
 */

export type PracticeStep = "blur" | "repeat" | "record" | "compare"

/** The steps this sitting goes through, in order. */
export function practiceSteps(): readonly PracticeStep[] {
  return ["blur", "repeat", "record", "compare"]
}

/** One short line naming what to do in the step. */
export function stepGuidance(step: PracticeStep, repeats: number): string {
  switch (step) {
    case "blur":
      return "Read the range with the rest of the page blurred, then tap Done reading to recite it."
    case "repeat":
      return `Recite it from memory ${repeats} ${repeats === 1 ? "time" : "times"}, then record yourself.`
    case "record":
      return "Recite it again, hidden, and record yourself as you go."
    case "compare":
      return "Listen to your recitation beside the blurred range, then grade it."
  }
}

/** Short labels for the step strip. */
export const PRACTICE_STEP_LABEL: Record<PracticeStep, string> = {
  blur: "Read",
  repeat: "Recite",
  record: "Record",
  compare: "Compare",
}
