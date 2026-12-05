import { describe, expect, it } from "vitest"
import {
  currentStep,
  PRACTICE_STEP_LABEL,
  practiceSteps,
  stepGuidance,
} from "../../src/lib/features/memorisation/model/practice-steps"

describe("currentStep", () => {
  it("recites first when listening is off", () => {
    expect(currentStep({ listenFirst: false, listened: false, revealed: false })).toBe("recite")
  })

  it("listens before reciting when listening first is on", () => {
    expect(currentStep({ listenFirst: true, listened: false, revealed: false })).toBe("listen")
  })

  it("moves on to reciting once the reciter has been heard", () => {
    expect(currentStep({ listenFirst: true, listened: true, revealed: false })).toBe("recite")
  })

  it("checks once the range is revealed, whatever came before", () => {
    expect(currentStep({ listenFirst: true, listened: false, revealed: true })).toBe("check")
    expect(currentStep({ listenFirst: false, listened: false, revealed: true })).toBe("check")
  })
})

describe("practiceSteps", () => {
  it("includes listening only when it is on", () => {
    expect(practiceSteps(false)).toEqual(["recite", "check"])
    expect(practiceSteps(true)).toEqual(["listen", "recite", "check"])
  })
})

describe("step copy", () => {
  it("names a label and a next action for every step", () => {
    expect(PRACTICE_STEP_LABEL).toEqual({ listen: "Listen", recite: "Recite", check: "Check" })
    expect(stepGuidance("listen")).toContain("Listen")
    expect(stepGuidance("recite")).toContain("Recite")
    expect(stepGuidance("check")).toContain("grade")
  })
})
