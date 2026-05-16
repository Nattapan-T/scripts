#!/usr/bin/env node
/* eslint-disable no-console */

import fs from 'fs'
import { createRequire } from 'module'
import path from 'path'
import postcss from 'postcss'

const require = createRequire(import.meta.url)

const ROOT = process.cwd()
const SRC_DIR = path.join(ROOT, 'src')
const CONFIG_PATH = path.join(ROOT, 'tailwind.config.js')
const REPORT_FILE = path.join(ROOT, 'gradient-color-report.json')
const IS_WRITE = process.argv.includes('--write')

const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', 'build', 'coverage', '__snapshots__'])
const report = []

function log(entry) {
  report.push({ mode: IS_WRITE ? 'write' : 'dry', ...entry })
}

function loadTailwind() {
  delete require.cache[CONFIG_PATH]
  const config = require(CONFIG_PATH)

  return {
    gradients: config.theme?.extend?.backgroundImage || {},
    colors: config.theme?.extend?.colors || {},
  }
}

const { gradients, colors } = loadTailwind()

function normalize(str) {
  return String(str).toLowerCase().replace(/\s+/g, '')
}

function extractHex(str) {
  return (String(str).match(/#[0-9a-fA-F]{6}/g) || []).map((h) => h.toLowerCase())
}

function hexToRgb(hex) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  }
}

function colorDistance(hex1, hex2) {
  const a = hexToRgb(hex1)
  const b = hexToRgb(hex2)
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2)
}

function similarColor(hex1, hex2, threshold = 50) {
  return colorDistance(hex1, hex2) < threshold
}

function isSameColorFamily(hexes, targetHexes) {
  if (!hexes.length || !targetHexes.length) return false
  return hexes.every((h) => targetHexes.some((t) => similarColor(h, t)))
}

function detectGroup(hexes) {
  if (!hexes.length) return 'unknown'

  const { r, g, b } = hexToRgb(hexes[0])

  // gold / yellow family first
  if (r > 190 && g > 150 && b < 180) return 'gold'
  if (g > r && g > b && g > 140) return 'green'
  if (b > r && b > g && b > 140) return 'blue'
  if (r > 200 && g > 90 && g < 190 && b < 120) return 'orange'
  if (r > g && r > b && r > 140) return 'red'
  if (Math.abs(r - g) < 30 && Math.abs(g - b) < 30) return 'gray'

  return 'mixed'
}

function splitTopLevelComma(value) {
  const parts = []
  let current = ''
  let depth = 0

  for (const ch of value) {
    if (ch === '(') depth += 1
    if (ch === ')') depth -= 1

    if (ch === ',' && depth === 0) {
      parts.push(current.trim())
      current = ''
      continue
    }

    current += ch
  }

  if (current.trim()) parts.push(current.trim())
  return parts
}

function extractLinearGradients(value) {
  const result = []
  const text = String(value)
  const keyword = 'linear-gradient('

  let index = 0

  while (index < text.length) {
    const start = text.indexOf(keyword, index)
    if (start === -1) break

    let i = start + keyword.length
    let depth = 1

    while (i < text.length && depth > 0) {
      if (text[i] === '(') depth += 1
      if (text[i] === ')') depth -= 1
      i += 1
    }

    result.push(text.slice(start, i))
    index = i
  }

  return result
}

function buildGradientMap() {
  return Object.entries(gradients).map(([key, value]) => ({
    key: `bg-${key}`,
    raw: value,
    hexes: extractHex(value),
  }))
}

const GRADIENT_MAP = buildGradientMap()

function matchGradient(input) {
  const normalized = normalize(input)
  const hexes = extractHex(input)

  for (const g of GRADIENT_MAP) {
    if (normalize(g.raw) === normalized) return g.key
  }

  for (const g of GRADIENT_MAP) {
    if (isSameColorFamily(hexes, g.hexes)) return g.key
  }

  return null
}

function flattenColors(obj, prefix = '') {
  const out = {}

  Object.entries(obj).forEach(([key, value]) => {
    if (typeof value === 'string') {
      out[value.toLowerCase()] = prefix ? `${prefix}-${key}` : key
    } else if (value && typeof value === 'object') {
      Object.assign(out, flattenColors(value, prefix ? `${prefix}-${key}` : key))
    }
  })

  return out
}

const COLOR_MAP = flattenColors(colors)

function addApplyBefore(decl, mappedClass) {
  const prev = decl.prev()

  if (prev?.type === 'atrule' && prev.name === 'apply') {
    const classes = new Set(prev.params.split(/\s+/).filter(Boolean))
    classes.add(mappedClass)
    prev.params = [...classes].join(' ')
    return
  }

  decl.before(postcss.atRule({ name: 'apply', params: mappedClass }))
}

function processGradientDecl(decl, file) {
  const value = decl.value
  if (!value.includes('linear-gradient')) return

  const layers = splitTopLevelComma(value)
  const linearGradients = extractLinearGradients(value)
  const hasUrl = /url\(/i.test(value)
  const hasMultipleTopLevelLayers = layers.length > 1
  const hexes = extractHex(value)
  const group = detectGroup(hexes)

  if (group === 'gold') {
    log({ type: 'SKIPPED_GOLD', file, prop: decl.prop, value })
    return
  }

  if (hasUrl) {
    for (const gradient of linearGradients) {
      const mapped = matchGradient(gradient)
      if (mapped) {
        log({
          type: 'COMPLEX_GRADIENT_MATCHED_REPORT_ONLY',
          file,
          prop: decl.prop,
          from: gradient,
          to: mapped,
          reason: 'contains url(); preserving original CSS',
        })
      }
    }

    log({ type: 'SKIPPED_COMPLEX_WITH_URL', file, prop: decl.prop, value })
    return
  }

  if (hasMultipleTopLevelLayers) {
    log({ type: 'SKIPPED_MULTI_LAYER_BACKGROUND', file, prop: decl.prop, value })
    return
  }

  if (linearGradients.length !== 1 || normalize(linearGradients[0]) !== normalize(value)) {
    log({ type: 'SKIPPED_COMPLEX_GRADIENT_VALUE', file, prop: decl.prop, value })
    return
  }

  const mapped = matchGradient(value)

  if (!mapped) {
    log({ type: 'GRADIENT_UNSAFE', file, prop: decl.prop, value, group })
    return
  }

  log({
    type: 'GRADIENT_TO_APPLY',
    file,
    prop: decl.prop,
    from: `${decl.prop}: ${value};`,
    to: `@apply ${mapped};`,
  })

  addApplyBefore(decl, mapped)
  decl.remove()
}

function processHexDecl(decl, file) {
  // Skip gradients here. Otherwise report will keep counting hex inside skipped gradients.
  if (/linear-gradient\(/i.test(decl.value)) return

  const hexes = extractHex(decl.value)

  for (const hex of hexes) {
    const token = COLOR_MAP[hex]

    if (!token) {
      log({ type: 'REMAINING_HEX', file, prop: decl.prop, value: hex })
      continue
    }

    log({ type: 'HEX_MAPPED', file, prop: decl.prop, from: hex, to: token })
    decl.value = decl.value.replaceAll(hex, `var(--${token})`)
  }
}

async function processCSS(file) {
  const before = fs.readFileSync(file, 'utf-8')
  const root = postcss.parse(before, { from: file })

  root.walkDecls((decl) => {
    processGradientDecl(decl, file)
  })

  root.walkDecls((decl) => {
    processHexDecl(decl, file)
  })

  const after = root.toString()

  if (after !== before) {
    log({ type: 'FILE_CHANGED', file })
    if (IS_WRITE) fs.writeFileSync(file, after)
  }
}

function walk(dir) {
  const files = []

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      files.push(...walk(full))
      continue
    }

    if (/\.(css|scss)$/.test(entry.name)) files.push(full)
  }

  return files
}

async function main() {
  const files = walk(SRC_DIR)

  for (const file of files) {
    await processCSS(file)
  }

  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2))

  const count = (type) => report.filter((item) => item.type === type).length

  console.log(`✅ Gradient/color mapper done in ${IS_WRITE ? 'write' : 'dry'} mode`)
  console.log(`Gradient to @apply: ${count('GRADIENT_TO_APPLY')}`)
  console.log(`Complex with url skipped: ${count('SKIPPED_COMPLEX_WITH_URL')}`)
  console.log(`Gold skipped: ${count('SKIPPED_GOLD')}`)
  console.log(`Multi-layer skipped: ${count('SKIPPED_MULTI_LAYER_BACKGROUND')}`)
  console.log(`Files changed: ${count('FILE_CHANGED')}`)
  console.log(`Report: ${path.relative(ROOT, REPORT_FILE)}`)
}

main()
