/**
 * Structural clean-code checks for QuranMemoriser.
 *
 * Biome handles formatting and style; this script guards the rules Biome
 * cannot see: file size, layer direction, and documented type escape hatches.
 *
 * Usage: node scripts/check-clean-code.mjs
 * Exit code 1 if any check fails.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve, sep } from "node:path"

const ROOT = process.cwd()
const SRC = join(ROOT, "src")

const TARGET_LINES = 300
const SOFT_LIMIT = 400
const HARD_LIMIT = 500

const failures = []
const warnings = []

function fail(message) {
  failures.push(message)
}

function warn(message) {
  warnings.push(message)
}

function walk(dir, visit) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, visit)
    else if (/\.(svelte|ts)$/.test(entry.name)) visit(full)
  }
}

function rel(path) {
  return relative(ROOT, path).split(sep).join("/")
}

function layer(path) {
  const pathInSrc = rel(path).replace(/^src\//, "")
  if (pathInSrc.startsWith("domain/")) return "domain"
  if (pathInSrc.includes("/data/")) return "data"
  if (pathInSrc.includes("/model/")) return "model"
  if (pathInSrc.includes("/components/")) return "components"
  return null
}

/** A layer may only import from layers to its right in the dependency rule. */
const ALLOWED = {
  domain: new Set(["domain"]),
  data: new Set(["domain", "data"]),
  model: new Set(["domain", "data", "model"]),
  components: new Set(["domain", "data", "model", "components"]),
}

function resolveImport(file, specifier) {
  if (!specifier.startsWith(".")) return null
  const base = resolve(dirname(file), specifier)
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.svelte.ts`,
    `${base}.svelte`,
    join(base, "index.ts"),
  ]
  return (
    candidates.find((candidate) => existsSync(candidate) && /\.(ts|svelte)$/.test(candidate)) ??
    null
  )
}

const files = []
walk(SRC, (file) => files.push(file))

// --- 1. File size -------------------------------------------------------

for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n").length
  const path = rel(file)
  if (lines > HARD_LIMIT) fail(`${path}: ${lines} lines (hard limit ${HARD_LIMIT})`)
  else if (lines > SOFT_LIMIT) warn(`${path}: ${lines} lines (soft limit ${SOFT_LIMIT})`)
  else if (lines > TARGET_LINES) warn(`${path}: ${lines} lines (target ${TARGET_LINES})`)
}

// --- 2. Layer direction -------------------------------------------------

for (const file of files) {
  const from = layer(file)
  if (!from) continue
  const allowed = ALLOWED[from]
  const content = readFileSync(file, "utf8")
  const specifiers = [...content.matchAll(/(?:from\s*|import\s*\()["']([^"']+)["']/g)].map(
    (match) => match[1],
  )

  for (const specifier of specifiers) {
    const target = resolveImport(file, specifier)
    if (!target) continue
    const to = layer(target)
    if (to && !allowed.has(to)) {
      fail(`${rel(file)} imports ${rel(target)} (${from} must not depend on ${to})`)
    }
  }
}

// --- 3. Documented type escape hatches ---------------------------------

const EXPLICIT_ANY = /\b(?:as|:)\s+any\b|<\s*any\s*>/
const SUPPRESSION = /@ts-(?:ignore|expect-error)\b/

for (const file of files) {
  const content = readFileSync(file, "utf8")
  const lines = content.split("\n")
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const at = `${rel(file)}:${index + 1}`
    if (EXPLICIT_ANY.test(line) && !line.includes("clean-code-ok")) {
      fail(`${at}: \`any\` type requires a \`clean-code-ok\` explanation`)
    }
    if (SUPPRESSION.test(line) && !/\s--\s+\S/.test(line)) {
      fail(`${at}: TypeScript suppression requires an explanation after \`--\``)
    }
  }
}

// --- Summary ------------------------------------------------------------

for (const warning of warnings) console.warn(`  warning: ${warning}`)
for (const failure of failures) console.error(`  error: ${failure}`)

if (failures.length > 0) {
  console.error(
    `\nClean code check FAILED: ${failures.length} error(s), ${warnings.length} warning(s).`,
  )
  process.exit(1)
}
console.log(`Clean code check passed (${warnings.length} warning(s)).`)
