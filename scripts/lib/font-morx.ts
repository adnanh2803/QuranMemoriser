/**
 * Disable the AAT `morx` metamorphosis table in the QCF page fonts.
 *
 * The KFGQPC QCF v1 page fonts are whole-word fonts: one glyph per printed
 * word, with no shaping expected. They still carry the AAT `morx` table of
 * the letter font they were cut from (7 KB of chains on page 566), and Core
 * Text applies it to the private-use glyphs anyway. A caught lookup then
 * substitutes or drops a word — page 566 loses يَكْتُبُونَ (68:47, FB7D) this
 * way — while HarfBuzz ignores `morx`, which is why Chromium and Android
 * render the page correctly.
 *
 * With no chains, a `morx` table does nothing: Core Text draws each word
 * glyph exactly as the font maps it. The table keeps its length, so only the
 * table's own bytes change; every other table is left byte-for-byte intact.
 */

const HEADER_SIZE = 8
const VERSION_2 = 2
const VERSION_3 = 3

/**
 * Replace the table's chains with none, in place. Returns whether the table
 * had chains to drop; a table that is already empty is left untouched.
 */
export function neutralizeMorx(morx: Uint8Array): boolean {
  if (morx.byteLength < HEADER_SIZE) return false
  const view = new DataView(morx.buffer, morx.byteOffset, morx.byteLength)
  if (view.getUint32(4) === 0) return false
  const version = view.getUint16(0)
  morx.fill(0)
  view.setUint16(0, version === VERSION_3 ? VERSION_3 : VERSION_2)
  return true
}
