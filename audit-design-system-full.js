/* eslint-disable @typescript-eslint/no-var-requires */
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(process.cwd(), 'src')
const EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.module.css'])

const results = {
  legacy: [],
  hex: [],
  rgb: [],
  tailwindDefault: [],
}

const LEGACY_REGEX = [
  /\b(light-light|dark-dark|soft-soft)\b/g,
  /\b(darkerer|lightestest)\b/g,
  /\b(bg|text|border)-[a-z]+-(medium|default)\b/g,
  /\b(white-light|black-light)\b/g,
  /\b(primary|secondary|tertiary)-(soft_light|softlight)\b/g,
]

const HEX_REGEX = /#[0-9a-fA-F]{3,6}\b/g
const RGB_REGEX = /rgba?\([^)]+\)/g

// Tailwind default colors
const TAILWIND_DEFAULT =
  /\b(bg|text|border)-(red|blue|green|yellow|gray|slate|zinc|neutral|stone|amber|lime|emerald|teal|cyan|sky|indigo|violet|purple|fuchsia|pink|rose)-(50|100|200|300|400|500|600|700|800|900)\b/g

function walk(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      if (['node_modules', '.next', 'dist', 'build', 'coverage', '__snapshots__'].includes(entry.name)) continue
      out.push(...walk(full))
    } else if (EXTS.has(path.extname(entry.name))) {
      out.push(full)
    }
  }
  return out
}

function scanFile(file) {
  const content = fs.readFileSync(file, 'utf8')

  LEGACY_REGEX.forEach((regex) => {
    const matches = content.match(regex)
    if (matches) {
      matches.forEach((m) => {
        results.legacy.push({ file, value: m })
      })
    }
  })

  const hex = content.match(HEX_REGEX)
  if (hex) {
    hex.forEach((h) => {
      results.hex.push({ file, value: h })
    })
  }

  const rgb = content.match(RGB_REGEX)
  if (rgb) {
    rgb.forEach((r) => {
      results.rgb.push({ file, value: r })
    })
  }

  const tw = content.match(TAILWIND_DEFAULT)
  if (tw) {
    tw.forEach((t) => {
      results.tailwindDefault.push({ file, value: t })
    })
  }
}

const files = walk(ROOT)
files.forEach(scanFile)

function summarize(list) {
  const map = {}
  list.forEach(({ value }) => {
    map[value] = (map[value] || 0) + 1
  })
  return map
}

const report = {
  totalFiles: files.length,
  legacyCount: results.legacy.length,
  hexCount: results.hex.length,
  rgbCount: results.rgb.length,
  tailwindDefaultCount: results.tailwindDefault.length,

  legacySummary: summarize(results.legacy),
  hexSummary: summarize(results.hex),
  rgbSummary: summarize(results.rgb),
  tailwindSummary: summarize(results.tailwindDefault),
}

fs.writeFileSync('design-system-audit.json', JSON.stringify(report, null, 2))

// eslint-disable-next-line no-console
console.log('✅ Audit done')
// eslint-disable-next-line no-console
console.log(JSON.stringify(report, null, 2))
