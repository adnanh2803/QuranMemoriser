/**
 * The basmalah band as QCF_BSML slots.
 *
 * The layout file's `basmalah.v1` is ayah 1:1 as printed on page 1: four
 * word slots (بِسْمِ / ٱللَّهِ / ٱلرَّحْمَٰنِ / ٱلرَّحِيمِ) in the page-1 font. The
 * band is drawn with QCF_BSML instead, whose slots are cut differently:
 * U+FB51 بِسْمِ, U+FB52 ٱللَّهِ ٱلرَّحْمَٰنِ, U+FB53 ٱلرَّحِيمِ. U+FB54 there is a
 * second بِّسْمِ, so passing the four page-1 slots through drew an extra
 * "bismi" after the full basmalah.
 */
export const BSML_BASMALAH = "\uFB51|\uFB52|\uFB53"

/** The QCF_BSML basmalah, checked against the layout file's page-1 slots. */
export function bsmlBasmalahGlyphs(layoutV1: string): string {
  const slots = layoutV1.split("|")
  const expected = BSML_BASMALAH.split("|")
  if (slots.length !== 4 || expected.some((slot, i) => slots[i] !== slot)) {
    throw new Error(`unexpected basmalah slots in the layout file: ${JSON.stringify(layoutV1)}`)
  }
  return BSML_BASMALAH
}
