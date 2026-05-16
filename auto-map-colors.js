import fs from 'fs'
import path from 'path'

const ROOT = path.resolve(process.cwd(), 'src')
const EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.scss', '.module.css'])

/**
 * ============================================================
 * 🎯 STRICT DESIGN SYSTEM RULES
 * ============================================================
 * 1. map เฉพาะสีที่มีใน DS เท่านั้น
 * 2. ถ้าไม่มีใน DS → ignore
 * 3. gradient → map เฉพาะ exact match
 * 4. semantic → ใช้ token ถ้ามีเท่านั้น
 * ============================================================
 */

// ✅ DESIGN SYSTEM TOKEN MAP (เฉพาะที่มีจริง)
const COLOR_MAP = {
  '#e32321': {
    text: 'var(--text-primary-default)',
    bg: 'var(--bg-red)',
    border: 'var(--border-primary)',
  },
  '#262626': {
    text: 'var(--text-secondary-default)',
    bg: 'var(--bg-dark)',
    border: 'var(--border-secondary)',
  },
  '#737373': {
    text: 'var(--text-tertiary-default)',
    bg: 'var(--bg-gray)',
    border: 'var(--border-tertiary)',
  },
  '#ffffff': {
    text: 'var(--text-onbgcolor-default)',
    bg: 'var(--bg-default)',
  },
  '#000000': {
    text: 'var(--text-dark-gray)',
    bg: 'var(--bg-super-darker)',
  },
}

// ✅ IGNORE LIST (brand / effect)
const IGNORE_HEX = [
  '#1877f2',
  '#ee1d52',
  '#00f7ef', // social
  '#c19d5f',
  '#ffbb45',
  '#e9c78f', // gold
]

// ✅ RGBA mapping (เฉพาะที่มีใน DS)
function mapRGBA(rgba) {
  if (rgba.includes('0,0,0,0.6')) return 'var(--overlay-default)'
  if (rgba.includes('0,0,0,0.8')) return 'var(--overlay-black-80)'
  return null // ❗ ignore ที่เหลือ
}

// ✅ gradient exact match ONLY
function mapGradient(line) {
  if (line.includes('#e32321') && line.includes('#b51e23') && line.includes('180deg')) {
    return '@apply bg-gradient-red-180;'
  }

  if (line.includes('#ffdd5b') && line.includes('#fe8000')) {
    return '@apply bg-gradient-red-to-orange;'
  }

  return null // ❗ ignore ถ้าไม่ exact
}

// ✅ detect context
function getContext(line) {
  if (line.includes('color') || line.includes('fill')) return 'text'
  if (line.includes('border')) return 'border'
  if (line.includes('background')) return 'bg'
  return 'bg'
}

// ✅ walk files
function walk(dir) {
  const out = []

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      if (['node_modules', '.next', 'dist', 'build', 'coverage', '__snapshots__'].includes(entry.name)) continue

      out.push(...walk(full))
    } else if (EXTS.has(path.extname(entry.name))) {
      if (full.includes('src/styles/globals.css')) continue
      out.push(full)
    }
  }

  return out
}

const report = {
  totalFiles: 0,
  changedFiles: 0,
  mapped: 0,
  ignored: 0,
  unknownHex: 0,
  unknownRGBA: 0,
  gradientsSkipped: 0,
}

const files = walk(ROOT)

files.forEach((file) => {
  let content = fs.readFileSync(file, 'utf8')
  let changed = false

  const lines = content.split('\n')

  const newLines = lines.map((line) => {
    let newLine = line

    // ============================================================
    // 1. FIX bg-[bg-xxx]
    // ============================================================
    newLine = newLine.replace(/bg-\[bg-(.*?)\]/g, 'bg-$1')

    // ============================================================
    // 2. GRADIENT (strict)
    // ============================================================
    if (newLine.includes('linear-gradient')) {
      const mapped = mapGradient(newLine)
      if (mapped) {
        report.mapped++
        changed = true
        return mapped
      } else {
        report.gradientsSkipped++
        return newLine
      }
    }

    // ============================================================
    // 3. HEX → TOKEN
    // ============================================================
    newLine = newLine.replace(/#[0-9a-fA-F]{6}/g, (hex) => {
      const key = hex.toLowerCase()

      if (IGNORE_HEX.includes(key)) {
        report.ignored++
        return hex
      }

      const context = getContext(newLine)
      const mapping = COLOR_MAP[key]

      if (mapping && mapping[context]) {
        report.mapped++
        changed = true
        return mapping[context]
      }

      report.unknownHex++
      return hex
    })

    // ============================================================
    // 4. RGBA
    // ============================================================
    newLine = newLine.replace(/rgba?\([^)]+\)/g, (rgba) => {
      const mapped = mapRGBA(rgba)
      if (mapped) {
        report.mapped++
        changed = true
        return mapped
      }

      report.unknownRGBA++
      return rgba
    })

    // ============================================================
    // 5. KEYWORD
    // ============================================================
    newLine = newLine.replace(/\btext-white\b/g, 'text-onbgcolor')

    // ============================================================
    // 6. SHADOW arbitrary
    // ============================================================
    const BUTTON_SHADOW = '0px 1px 0px 0px rgba(0, 0, 0, 0.05)'
    if (newLine.includes(BUTTON_SHADOW)) {
      newLine = newLine.replace(`shadow-[${BUTTON_SHADOW.replace(/ /g, '_')}]`, 'shadow-button')
    }

    return newLine
  })

  const newContent = newLines.join('\n')

  if (newContent !== content) {
    fs.writeFileSync(file, newContent)
    report.changedFiles++
  }

  report.totalFiles++
})

// ============================================================
// REPORT
// ============================================================
fs.writeFileSync('design-system-final-report.json', JSON.stringify(report, null, 2))

console.log('✅ FINAL DS enforcement done')
console.log(report)
