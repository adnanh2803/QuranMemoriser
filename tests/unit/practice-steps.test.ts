import { describe, expect, it } from "vitest"
import {
  PRACTICE_STEP_LABEL,
  practiceSteps,
  stepGuidance,
} from "../../src/lib/features/memorisation/model/practice-steps"

describe("practiceSteps", () => {
  it("looks at the range, repeats it, records it, then compares", () => {
    expect(practiceSteps()).toEqual(["blur", "repeat", "record", "compare"])
  })
})

describe("step copy", () => {
  it("names a label and a line for every step", () => {
    expect(PRACTICE_STEP_LABEL).toEqual({
      blur: "Read",
      repeat: "Recite",
      record: "Record",
      compare: "Compare",
    })
    expect(stepGuidance("blur", 3)).toContain("Done reading")
    expect(stepGuidance("repeat", 5)).toContain("5 times")
    expect(stepGuidance("record", 3)).toContain("hidden")
    expect(stepGuidance("compare", 3)).toContain("grade")
  })

  it("counts a single recitation as one time", () => {
    expect(stepGuidance("repeat", 1)).toContain("1 time")
  })
})
