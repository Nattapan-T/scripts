// scripts/audit-design-tokens.js
import fs from 'fs'
import path from 'path'

const ROOT = path.resolve(process.cwd(), 'src')
const EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.module.css'])

const badPatterns = [
  { name: 'double-prefix-bg', regex: /\bbg-bg-[\w-]+\b/g },
  { name: 'double-prefix-text', regex: /\btext-text-[\w-]+\b/g },
  { name: 'double-prefix-border', regex: /\bborder-border-[\w-]+\b/g },
  {
    name: 'semantic-bg-misuse',
    regex: /\bbg-(primary|secondary|tertiary|error|warning|success|info)(?:[-_][\w-]+)?\b/g,
  },
  { name: 'snake-case-token', regex: /\b(?:bg|text|border|fill|outline)-[\w-]*_[\w-]*\b/g },
]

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

const files = walk(ROOT)
const findings = []
const totals = {}

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8')
  for (const rule of badPatterns) {
    const matches = [...content.matchAll(rule.regex)]
    if (!matches.length) continue
    totals[rule.name] = (totals[rule.name] || 0) + matches.length
    findings.push({
      file: path.relative(process.cwd(), file),
      rule: rule.name,
      matches: matches.map((m) => m[0]),
      count: matches.length,
    })
  }
}

const report = {
  filesScanned: files.length,
  totals,
  findings,
}

fs.mkdirSync(path.resolve(process.cwd(), 'reports'), { recursive: true })
fs.writeFileSync(path.resolve(process.cwd(), 'reports/design-token-audit.json'), JSON.stringify(report, null, 2))
// eslint-disable-next-line no-console
console.log(JSON.stringify(report, null, 2))
