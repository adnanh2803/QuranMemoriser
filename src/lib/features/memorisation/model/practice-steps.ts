/**
 * The steps of one review, in the order a reader takes them.
 *
 * Every range goes through Listen (only when "listen first" is on), Recite, and
 * Check. Check is where the text is revealed, the reader's own take is played
 * beside it, and the range is graded, so the flow has three steps rather than
 * four. The order lives here as data: the bar shows one step at a time, and a
 * test can read the same answer the screen does.
 */

export type PracticeStep = "listen" | "recite" | "check"

export interface PracticeStepInput {
  /** The reciter is heard before the reader recites ("listen first"). */
  listenFirst: boolean
  /** The reader has finished listening to the reciter for this range. */
  listened: boolean
  /** The range's text is on screen: the veil is lifted. */
  revealed: boolean
}

/** The step the reader is on for the current range. */
export function currentStep(input: PracticeStepInput): PracticeStep {
  if (input.revealed) return "check"
  if (input.listenFirst && !input.listened) return "listen"
  return "recite"
}

/** The steps this sitting goes through, in order; Listen only when it is on. */
export function practiceSteps(listenFirst: boolean): readonly PracticeStep[] {
  return listenFirst ? ["listen", "recite", "check"] : ["recite", "check"]
}

/** One short line naming what to do in the step. */
export function stepGuidance(step: PracticeStep): string {
  switch (step) {
    case "listen":
      return "Listen to the reciter, then recite the range from memory."
    case "recite":
      return "Recite from memory. Record yourself if you want to check it, then reveal."
    case "check":
      return "Compare with the text and your recording, then grade it."
  }
}

/** Short labels for the step strip. */
export const PRACTICE_STEP_LABEL: Record<PracticeStep, string> = {
  listen: "Listen",
  recite: "Recite",
  check: "Check",
}
