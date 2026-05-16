// scripts/fix-design-tokens.js
import fs from 'fs'
import path from 'path'

const ROOT = path.resolve(process.cwd(), 'src')
const EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.module.css'])

const replacements = [
  // background: semantic misuse -> background layer
  [/\bbg-secondary-soft_light\b/g, 'bg-soft'],
  [/\bbg-secondary-soft\b/g, 'bg-soft'],
  [/\bbg-secondary-light\b/g, 'bg-light'],
  [/\bbg-secondary-default\b/g, 'bg-dark'],
  [/\bbg-secondary-darker\b/g, 'bg-darker'],

  [/\bbg-primary-soft_light\b/g, 'bg-red-soft'],
  [/\bbg-primary-soft\b/g, 'bg-red-soft'],
  [/\bbg-primary-default\b/g, 'bg-red'],

  [/\bbg-success-soft_light\b/g, 'bg-green-soft'],
  [/\bbg-success-soft\b/g, 'bg-green-soft'],
  [/\bbg-warning-soft_light\b/g, 'bg-yellow-soft'],
  [/\bbg-warning-soft\b/g, 'bg-yellow-soft'],
  [/\bbg-info-soft_light\b/g, 'bg-blue-soft'],
  [/\bbg-info-soft\b/g, 'bg-blue-soft'],

  // snake_case -> kebab/flat
  [/\bbg-green-soft_light\b/g, 'bg-green-soft'],
  [/\bbg-blue-soft_light\b/g, 'bg-blue-soft'],
  [/\bbg-red-soft_light\b/g, 'bg-red-soft'],
  [/\bbg-yellow-soft_light\b/g, 'bg-yellow-soft'],
  [/\bfill-text-tertiary_light\b/g, 'fill-light-gray'],

  // text: remove double prefix
  [/\btext-text-primary\b/g, 'text-primary'],
  [/\btext-text-primary-darker\b/g, 'text-primary-darker'],
  [/\btext-text-secondary\b/g, 'text-secondary'],
  [/\btext-text-secondary-darker\b/g, 'text-secondary-darker'],
  [/\btext-text-tertiary\b/g, 'text-tertiary'],
  [/\btext-text-tertiary-darker\b/g, 'text-tertiary-darker'],
  [/\btext-text-onbg\b/g, 'text-onbg'],
  [/\btext-text-inverse\b/g, 'text-inverse'],
  [/\btext-text-disable\b/g, 'text-disable'],
  [/\btext-text-error\b/g, 'text-error'],
  [/\btext-text-warning\b/g, 'text-warning'],
  [/\btext-text-success\b/g, 'text-success'],
  [/\btext-text-info\b/g, 'text-info'],

  // special bad legacy
  [/\btext-text-tertiary-black\b/g, 'text-secondary'],

  // border: remove double prefix
  [/\bborder-border-primary\b/g, 'border-primary'],
  [/\bborder-border-primary-darker\b/g, 'border-primary-darker'],
  [/\bborder-border-secondary\b/g, 'border-secondary'],
  [/\bborder-border-secondary-darker\b/g, 'border-secondary-darker'],
  [/\bborder-border-tertiary\b/g, 'border-tertiary'],
  [/\bborder-border-tertiary-darker\b/g, 'border-tertiary-darker'],
  [/\bborder-border-disable\b/g, 'border-disable'],
  [/\bborder-border-onbg\b/g, 'border-onbg'],
  [/\bborder-border-error\b/g, 'border-error'],
  [/\bborder-border-warning\b/g, 'border-warning'],
  [/\bborder-border-success\b/g, 'border-success'],
  [/\bborder-border-info\b/g, 'border-info'],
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

let changed = 0
for (const file of walk(ROOT)) {
  const original = fs.readFileSync(file, 'utf8')
  let next = original
  for (const [from, to] of replacements) {
    next = next.replace(from, to)
  }
  if (next !== original) {
    fs.writeFileSync(file, next)
    changed++
    // eslint-disable-next-line no-console
    console.log('fixed', path.relative(process.cwd(), file))
  }
}
// eslint-disable-next-line no-console
console.log('changed files:', changed)
