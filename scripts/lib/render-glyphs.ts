/**
 * Codepoints written into the app's page chunks.
 *
 * The QCF page fonts contain whole-word outlines, but browsers may still shape
 * Arabic presentation forms and drop a line's first word on some devices.
 * Every QCF page font maps ASCII `>` to the exact same outline as U+FB6E, so
 * emitting `>` preserves the printed glyph without invoking Arabic shaping.
 * This is applied to the output only; source validation keeps the API's codes.
 */
const RENDER_OVERRIDES: Readonly<Record<string, string>> = {
  "\uFB6E": ">",
}

export function renderGlyph(code: string): string {
  return [...code].map((char) => RENDER_OVERRIDES[char] ?? char).join("")
}
