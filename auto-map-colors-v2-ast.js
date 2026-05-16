#!/usr/bin/env node
/* eslint-disable no-console */

/**
 * Design System Color Migration v2 — AST based, safer than regex-only migration.
 *
 * What it does safely:
 * - Parses CSS / SCSS / CSS Modules with PostCSS.
 * - Parses JS / JSX / TS / TSX with Babel AST.
 * - Maps hardcoded HEX / rgba / Tailwind default color classes to existing design-system classes.
 * - Fixes invalid Tailwind classes like bg-[bg-yellow-light].
 * - Converts safe @apply arbitrary colors, for example bg-[#e32321] -> bg-red.
 * - Converts safe CSS declarations, for example color: #262626 -> color: var(--text-secondary-default).
 * - Converts safe border declarations, for example border-top: 3px solid #eab308 -> border-top: 3px solid var(--border-warning).
 * - Converts only exact known gradient declarations to @apply bg-gradient-*.
 * - Reports unsafe gradients / multi-layer backgrounds / unknown colors instead of changing them.
 *
 * Install:
 *   npm i -D postcss postcss-value-parser @babel/parser @babel/traverse @babel/generator @babel/types
 *
 * Dry run:
 *   node scripts/auto-map-colors-v2-ast.js --dry
 *
 * Apply changes:
 *   node scripts/auto-map-colors-v2-ast.js --write
 *
 * Report:
 *   design-system-change-report.v2.json
 */

import generateModule from '@babel/generator'
import parser from '@babel/parser'
import traverseModule from '@babel/traverse'
import * as t from '@babel/types'
import fs from 'fs'
import { createRequire } from 'module'
import path from 'path'
import postcss from 'postcss'
import valueParser from 'postcss-value-parser'

const require = createRequire(import.meta.url)
const traverse = traverseModule.default
const generate = generateModule.default

const ROOT = process.cwd()
const SRC_DIR = path.resolve(ROOT, 'src')
const REPORT_FILE = path.resolve(ROOT, 'design-system-change-report.v2.json')
const MODE = process.argv.includes('--write') ? 'write' : 'dry'
const IS_WRITE = MODE === 'write'

const EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.scss', '.module.css'])
const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', 'build', 'coverage', '__snapshots__'])
const SKIP_FILES = new Set([path.normalize('src/styles/globals.css'), path.normalize('tailwind.config.js')])

const report = []

function addReport(entry) {
  report.push({
    mode: IS_WRITE ? 'write' : 'dry',
    ...entry,
  })
}

function normalizeHex(hex) {
  if (!hex) return hex
  const raw = hex.trim().toLowerCase()
  if (/^#[0-9a-f]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`
  }
  return raw
}

function normalizeValue(value) {
  return String(value).toLowerCase().replace(/\s+/g, '').replace(/;$/g, '').replace(/,0\)/g, ',0)')
}

function isCssFile(file) {
  return /\.(css|scss)$/.test(file)
}

function isJsFile(file) {
  return /\.(js|jsx|ts|tsx)$/.test(file)
}

function walk(dir) {
  const out = []

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    const relative = path.normalize(path.relative(ROOT, full))

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      out.push(...walk(full))
      continue
    }

    if (!EXTS.has(path.extname(entry.name))) continue
    if (SKIP_FILES.has(relative)) continue

    out.push(full)
  }

  return out
}

function readTailwindConfig() {
  const configPath = path.resolve(ROOT, 'tailwind.config.js')

  try {
    delete require.cache[configPath]
    return require(configPath)
  } catch (error) {
    addReport({ type: 'CONFIG_READ_ERROR', file: configPath, message: error.message })
    return null
  }
}

const tailwindConfig = readTailwindConfig()

function collectTailwindKeys(config) {
  const extend = config?.theme?.extend ?? {}
  return {
    colors: new Set(Object.keys(extend.colors ?? {})),
    backgroundImage: new Map(Object.entries(extend.backgroundImage ?? {})),
    boxShadow: new Set(Object.keys(extend.boxShadow ?? {})),
  }
}

const TW = collectTailwindKeys(tailwindConfig)

function classExists(className) {
  const raw = className.replace(/^(hover|focus|active|disabled|desktop|tablet|mobile|md|sm|lg|xl|2xl):/, '')

  if (raw.startsWith('bg-gradient-')) {
    return TW.backgroundImage.has(raw.replace(/^bg-/, ''))
  }

  if (raw.startsWith('shadow-')) {
    return TW.boxShadow.has(raw.replace(/^shadow-/, ''))
  }

  if (raw.startsWith('bg-')) return TW.colors.has(raw.replace(/^bg-/, ''))
  if (raw.startsWith('text-')) return TW.colors.has(raw.replace(/^text-/, ''))
  if (raw.startsWith('border-')) return TW.colors.has(raw)
  if (raw.startsWith('fill-')) return TW.colors.has(raw.replace(/^fill-/, ''))
  if (raw.startsWith('stroke-')) return TW.colors.has(raw.replace(/^stroke-/, ''))

  return true
}

function safeClass(className) {
  return classExists(className) ? className : null
}

/**
 * Tailwind class + CSS variable mapping.
 * Keep values aligned with tailwind.config.js and globals.css.
 */
const COLOR_MAP = {
  '#ffffff': {
    bg: 'bg-base',
    text: 'text-onbg',
    border: 'border-onbgcolor',
    fill: 'fill-onbg',
    stroke: 'stroke-onbg',
    css: { bg: 'var(--bg-default)', text: 'var(--text-onbgcolor-default)', border: 'var(--border-onbgcolor)' },
  },
  '#000000': {
    bg: 'bg-super-darker',
    text: 'text-black',
    border: 'border-accent-super-darker',
    css: { bg: 'var(--bg-super-darker)', text: 'var(--fg-black)', border: 'var(--border-accent-super-darker)' },
  },
  '#e32321': {
    bg: 'bg-red',
    text: 'text-primary',
    border: 'border-primary',
    fill: 'fill-primary',
    stroke: 'stroke-primary',
    css: { bg: 'var(--bg-red)', text: 'var(--text-primary-default)', border: 'var(--border-primary)' },
  },
  '#b91c1c': {
    bg: 'bg-red-dark',
    text: 'text-primary-xl',
    border: 'border-accent-red-dark',
    css: { bg: 'var(--bg-red-dark)', text: 'var(--primary-xl)', border: 'var(--border-accent-red-dark)' },
  },
  '#7f1d1d': {
    bg: 'bg-red-darker',
    text: 'text-primary-darker',
    border: 'border-primary-darker',
    css: { bg: 'var(--bg-red-darker)', text: 'var(--text-primary-darker)', border: 'var(--border-primary-darker)' },
  },
  '#dc2626': {
    bg: 'bg-primary-lg',
    text: 'text-primary-lg',
    border: 'border-accent-red-dark',
    css: { bg: 'var(--primary-lg)', text: 'var(--primary-lg)', border: 'var(--border-accent-red-dark)' },
  },
  '#fca5a5': {
    bg: 'bg-red-light',
    border: 'border-accent-red-light',
    css: { bg: 'var(--bg-red-light)', border: 'var(--border-accent-red-light)' },
  },
  '#fef2f2': {
    bg: 'bg-red-soft',
    css: { bg: 'var(--bg-red-s-light)' },
  },

  '#262626': {
    bg: 'bg-dark',
    text: 'text-secondary',
    border: 'border-secondary',
    fill: 'fill-secondary',
    stroke: 'stroke-secondary',
    css: { bg: 'var(--bg-dark)', text: 'var(--text-secondary-default)', border: 'var(--border-secondary)' },
  },
  '#171717': {
    bg: 'bg-darker',
    text: 'text-tertiary-darker',
    border: 'border-accent-darker',
    css: { bg: 'var(--bg-darker)', text: 'var(--text-tertiary-darker)', border: 'var(--border-accent-darker)' },
  },
  '#080808': {
    bg: 'bg-secondary-darker',
    css: { bg: 'var(--secondary-darker)' },
  },
  '#737373': {
    bg: 'bg-gray',
    text: 'text-tertiary',
    border: 'border-tertiary',
    fill: 'fill-tertiary',
    stroke: 'stroke-tertiary',
    css: { bg: 'var(--bg-gray)', text: 'var(--text-tertiary-default)', border: 'var(--border-tertiary)' },
  },
  '#a3a3a3': {
    bg: 'bg-gray',
    text: 'text-tertiary-md',
    border: 'border-accent-gray',
    css: { bg: 'var(--bg-gray)', text: 'var(--tertiary-md)', border: 'var(--border-accent-gray)' },
  },
  '#d4d4d4': {
    bg: 'bg-gray-light',
    text: 'text-disable',
    border: 'border-disable',
    css: { bg: 'var(--bg-gray-light)', text: 'var(--text-disable)', border: 'var(--border-disable)' },
  },
  '#e5e5e5': {
    bg: 'bg-gray-soft',
    text: 'text-tertiary-xs',
    border: 'border-accent-gray-s-light',
    css: { bg: 'var(--bg-gray-s-light)', text: 'var(--tertiary-xs)', border: 'var(--border-accent-gray-s-light)' },
  },
  '#f5f5f5': {
    bg: 'bg-light',
    border: 'border-accent-light',
    css: { bg: 'var(--bg-light)', border: 'var(--border-accent-light)' },
  },
  '#fafafa': {
    bg: 'bg-soft',
    text: 'text-inverse',
    css: { bg: 'var(--bg-s-light)', text: 'var(--text-inverse)' },
  },

  '#eab308': {
    bg: 'bg-yellow',
    text: 'text-warning',
    border: 'border-warning',
    css: { bg: 'var(--bg-yellow)', text: 'var(--text-warning)', border: 'var(--border-warning)' },
  },
  '#fde047': {
    bg: 'bg-yellow-light',
    border: 'border-accent-yellow-light',
    css: { bg: 'var(--bg-yellow-light)', border: 'var(--border-accent-yellow-light)' },
  },
  '#fefce8': {
    bg: 'bg-yellow-soft',
    css: { bg: 'var(--bg-yellow-s-light)' },
  },
  '#fef9c3': {
    bg: 'bg-yellow-light',
    css: { bg: 'var(--warning-light)' },
  },

  '#22c55e': {
    bg: 'bg-green',
    text: 'text-success',
    border: 'border-success',
    fill: 'fill-success',
    stroke: 'stroke-success',
    css: { bg: 'var(--bg-green)', text: 'var(--text-success)', border: 'var(--border-success)' },
  },
  '#16a34a': {
    bg: 'bg-success-lg',
    text: 'text-success-lg',
    css: { bg: 'var(--success-lg)', text: 'var(--success-lg)' },
  },
  '#15803d': {
    bg: 'bg-green-dark',
    text: 'text-success-darker',
    border: 'border-success-darker',
    css: { bg: 'var(--bg-green-dark)', text: 'var(--text-success-darker)', border: 'var(--border-success-darker)' },
  },
  '#14532d': {
    bg: 'bg-green-darker',
    text: 'text-success-darker',
    css: { bg: 'var(--bg-green-darker)', text: 'var(--text-success-darker)' },
  },
  '#f0fdf4': {
    bg: 'bg-green-soft',
    css: { bg: 'var(--bg-green-s-light)' },
  },

  '#3b82f6': {
    bg: 'bg-blue',
    text: 'text-info',
    border: 'border-info',
    css: {
      bg: 'var(--bg-blue)',
      text: 'var(--text-info)',
      border: 'var(--border-info)',
    },
  },
  '#1d4ed8': {
    bg: 'bg-blue-dark',
    text: 'text-info-darker',
    border: 'border-info-darker',
    css: { bg: 'var(--bg-blue-dark)', text: 'var(--text-info-darker)', border: 'var(--border-info-darker)' },
  },
  '#1e3a8a': {
    bg: 'bg-blue-darker',
    text: 'text-info-darker',
    css: { bg: 'var(--bg-blue-darker)', text: 'var(--text-info-darker)' },
  },
  '#eff6ff': {
    bg: 'bg-blue-soft',
    css: { bg: 'var(--bg-blue-s-light)' },
  },
  '#e82410': { bg: 'bg-red', text: 'text-primary' },
  '#a30f00': { bg: 'bg-red-darker', text: 'text-primary-darker' },
  '#fef6f6': { bg: 'bg-red-soft' },
  '#2bc463': {
    bg: 'bg-success',
    text: 'text-success',
    border: 'border-success',
    css: {
      bg: 'var(--bg-success)',
      text: 'var(--text-success)',
      border: 'var(--border-success)',
    },
  },
  '#19763b': {
    bg: 'bg-success-dark',
    text: 'text-success-dark',
    border: 'border-success-dark',
    css: {
      bg: 'var(--bg-success-dark)',
      text: 'var(--text-success-dark)',
      border: 'var(--border-success-dark)',
    },
  },
  '#ffbb45': {
    bg: 'bg-warning',
    text: 'text-warning',
    border: 'border-warning',
    css: {
      bg: 'var(--bg-warning)',
      text: 'var(--text-warning)',
      border: 'var(--border-warning)',
    },
  },
}

const TAILWIND_DEFAULT_CLASS_MAP = {
  'bg-white': 'bg-base',
  'text-white': 'text-onbg',
  'border-white': 'border-onbgcolor',
  'fill-white': 'fill-onbgcolor',
  'stroke-white': 'stroke-onbg',

  'bg-black': 'bg-super-darker',
  'text-black': 'text-secondary',
  'border-black': 'border-accent-super-darker',

  'bg-red-500': 'bg-red',
  'text-red-500': 'text-primary',
  'border-red-500': 'border-primary',
  'bg-red-700': 'bg-red-dark',
  'bg-red-900': 'bg-red-darker',

  'bg-yellow-500': 'bg-yellow',
  'text-yellow-500': 'text-warning',
  'border-yellow-500': 'border-warning',
  'bg-yellow-50': 'bg-yellow-soft',

  'bg-green-500': 'bg-green',
  'text-green-500': 'text-success',
  'border-green-500': 'border-success',
  'bg-green-50': 'bg-green-soft',

  'bg-blue-500': 'bg-blue',
  'text-blue-500': 'text-info',
  'border-blue-500': 'border-info',
  'bg-blue-50': 'bg-blue-soft',

  'bg-neutral-50': 'bg-soft',
  'bg-neutral-100': 'bg-light',
  'bg-neutral-200': 'bg-gray-soft',
  'bg-neutral-300': 'bg-gray-light',
  'bg-neutral-500': 'bg-gray',
  'text-neutral-500': 'text-tertiary',
  'border-neutral-300': 'border-disable',
  '#337fff': { bg: 'bg-blue', text: 'text-info' },
  '#5a5a5a': { text: 'text-tertiary' },
}

function suggestTextFromBg(bgClass) {
  if (bgClass.includes('red')) return 'text-primary'
  if (bgClass.includes('green')) return 'text-success'
  if (bgClass.includes('yellow')) return 'text-warning'
  if (bgClass.includes('blue')) return 'text-info'
  return null
}

function getClassByContext(hex, context) {
  const key = normalizeHex(hex)
  const mapping = COLOR_MAP[key]
  if (!mapping) return null

  const preferred = mapping[context]

  if (preferred) return safeClass(preferred)

  if (!preferred) {
    // Fallback: if context is text but only bg is available, suggest text from bg
    if (context === 'text' && mapping.bg) {
      const suggested = suggestTextFromBg(mapping.bg)
      if (suggested) {
        addReport({
          type: 'CONTEXT_FALLBACK_SUGGESTED',
          value: hex,
          context,
          fallback: suggested,
          from: mapping.bg,
        })
        return safeClass(suggested)
      }
    }

    addReport({
      type: 'CONTEXT_MISMATCH',
      value: hex,
      context,
      available: Object.keys(mapping),
    })
    return null
  }

  return null
}

function getCssVarByContext(hex, context) {
  const key = normalizeHex(hex)
  const mapping = COLOR_MAP[key]
  if (!mapping?.css) return null

  if (context === 'border') return mapping.css.border ?? mapping.css.bg ?? mapping.css.text
  if (context === 'text') return mapping.css.text ?? mapping.css.bg
  return mapping.css.bg ?? mapping.css.text ?? mapping.css.border
}

function inferCssContext(prop) {
  const p = prop.toLowerCase()
  if (p.includes('border') || p.includes('outline')) return 'border'
  if (
    p === 'color' ||
    p.includes('fill') ||
    p.includes('stroke') ||
    p.includes('text-decoration-color') ||
    p.includes('caret-color')
  )
    return 'text'
  if (p.includes('shadow') || p.includes('filter')) return 'effect'
  return 'bg'
}

function mapRgbaToClass(value, context) {
  const normalized = normalizeValue(value)

  const overlayMap = [
    ['rgba(0,0,0,0.6)', 'bg-overlay'],
    ['rgba(0,0,0,0.8)', 'bg-overlay-black-80'],
    ['rgba(255,255,255,0.6)', 'bg-overlay-inverse'],
  ]

  for (const [from, to] of overlayMap) {
    if (normalized === from || normalized.includes(from)) return safeClass(to)
  }

  if (context === 'effect') {
    if (normalized.includes('rgba(227,35,33')) return safeClass('shadow-button')
    if (normalized.includes('rgba(0,0,0,0.1)')) return safeClass('shadow-base')
    if (normalized.includes('rgba(0,0,0,0.3)')) return safeClass('shadow-popover')
  }

  return null
}

function mapRgbaToCssVar(value) {
  const normalized = normalizeValue(value)

  if (normalized === 'rgba(0,0,0,0.6)' || normalized.includes('rgba(0,0,0,0.6)')) return 'var(--overlay-default)'
  if (normalized === 'rgba(0,0,0,0.8)' || normalized.includes('rgba(0,0,0,0.8)')) return 'var(--overlay-black-80)'
  if (normalized === 'rgba(255,255,255,0.6)' || normalized.includes('rgba(255,255,255,0.6)'))
    return 'var(--overlay-inverse)'

  return null
}

function extractGradientRegistry() {
  const registry = new Map()

  for (const [key, value] of TW.backgroundImage.entries()) {
    registry.set(normalizeValue(value), `bg-${key}`)
  }

  return registry
}

const GRADIENT_REGISTRY = extractGradientRegistry()

function hasGradient(value) {
  return /(linear|radial|conic)-gradient\(/i.test(value)
}

function hasUrl(value) {
  return /url\(/i.test(value)
}

function hasMultipleLayers(value) {
  let depth = 0
  for (const ch of value) {
    if (ch === '(') depth += 1
    if (ch === ')') depth -= 1
    if (ch === ',' && depth === 0) return true
  }
  return false
}

function mapExactGradientToClass(value) {
  const normalized = normalizeValue(value)
  return GRADIENT_REGISTRY.get(normalized) ?? null
}

function migrateClassToken(rawToken) {
  let token = rawToken

  // Fix invalid classes from old script: bg-[bg-yellow-light] -> bg-yellow-light
  token = token.replace(
    /^(hover:|focus:|active:|disabled:|desktop:|tablet:|mobile:|md:|sm:|lg:|xl:|2xl:)?bg-\[bg-([a-z0-9-]+)\]$/i,
    '$1bg-$2',
  )

  const variantMatch = token.match(/^((?:[a-z0-9-]+:)*)((?:bg|text|border|fill|stroke)-\[#([0-9a-fA-F]{3,6})\])$/)
  if (variantMatch) {
    const [, variants, , hex] = variantMatch
    const prefix = token.includes('text-[')
      ? 'text'
      : token.includes('border-[')
        ? 'border'
        : token.includes('fill-[')
          ? 'fill'
          : token.includes('stroke-[')
            ? 'stroke'
            : 'bg'
    const mapped = getClassByContext(
      `#${hex}`,
      prefix === 'border' ? 'border' : prefix === 'text' || prefix === 'fill' || prefix === 'stroke' ? 'text' : 'bg',
    )
    if (mapped) return `${variants}${mapped}`
  }

  const defaultMapped = TAILWIND_DEFAULT_CLASS_MAP[token]
  if (defaultMapped && safeClass(defaultMapped)) return defaultMapped

  return token
}

function migrateClassString(value, file, locLabel) {
  const oldValue = value

  const nextValue = value
    .split(/(\s+)/)
    .map((part) => (part.trim() ? migrateClassToken(part) : part))
    .join('')

  if (nextValue !== oldValue) {
    addReport({ type: 'CLASS_STRING_CHANGED', file, loc: locLabel, from: oldValue, to: nextValue })
  }

  return nextValue
}

function migrateApplyParams(params, file, locLabel) {
  return migrateClassString(params, file, locLabel)
}

function replaceColorsInCssValue(value, context, file, locLabel) {
  let changed = false
  let unsafe = false

  const parsed = valueParser(value)

  parsed.walk((node) => {
    if (node.type === 'word' && /^#[0-9a-fA-F]{3,6}$/.test(node.value)) {
      const cssVar = getCssVarByContext(node.value, context)
      if (!cssVar) {
        addReport({ type: 'UNKNOWN_HEX_IN_CSS_VALUE', file, loc: locLabel, value: node.value, context })
        unsafe = true
        return
      }
      addReport({ type: 'CSS_VALUE_HEX_CHANGED', file, loc: locLabel, from: node.value, to: cssVar, context })
      node.value = cssVar
      changed = true
    }

    if (node.type === 'function' && /^rgba?$/i.test(node.value)) {
      const original = valueParser.stringify(node)
      const cssVar = mapRgbaToCssVar(original)
      if (cssVar) {
        addReport({ type: 'CSS_VALUE_RGBA_CHANGED', file, loc: locLabel, from: original, to: cssVar, context })
        node.type = 'word'
        node.value = cssVar
        node.nodes = []
        changed = true
      }
    }
  })

  return { value: changed ? parsed.toString() : value, changed, unsafe }
}

function migrateCss(content, file) {
  const root = postcss.parse(content, { from: file })

  root.walkAtRules('apply', (atRule) => {
    const before = atRule.params
    const after = migrateApplyParams(before, file, `@apply:${atRule.source?.start?.line ?? '?'}`)

    if (after !== before) atRule.params = after
  })

  root.walkDecls((decl) => {
    const prop = decl.prop
    const value = decl.value
    const context = inferCssContext(prop)
    const loc = `${prop}:${decl.source?.start?.line ?? '?'}`

    if (hasGradient(value)) {
      const canConvertToApply =
        ['background', 'background-image'].includes(prop.toLowerCase()) && !hasUrl(value) && !hasMultipleLayers(value)
      const mapped = canConvertToApply ? mapExactGradientToClass(value) : null

      if (mapped && safeClass(mapped)) {
        addReport({
          type: 'GRADIENT_DECL_CHANGED_TO_APPLY',
          file,
          loc,
          from: `${prop}: ${value};`,
          to: `@apply ${mapped};`,
        })
        decl.replaceWith(postcss.atRule({ name: 'apply', params: mapped }))
      } else {
        addReport({
          type: canConvertToApply ? 'UNMAPPED_GRADIENT_REVIEW_REQUIRED' : 'COMPLEX_GRADIENT_REVIEW_REQUIRED',
          file,
          loc,
          value: `${prop}: ${value};`,
          reason: hasUrl(value)
            ? 'contains url()'
            : hasMultipleLayers(value)
              ? 'multi-layer background'
              : 'no exact gradient token in tailwind.config.js',
        })
      }

      return
    }

    if (context === 'effect') {
      const mappedClass = mapRgbaToClass(value, context)
      if (mappedClass && prop.toLowerCase() === 'box-shadow') {
        addReport({
          type: 'BOX_SHADOW_CHANGED_TO_APPLY',
          file,
          loc,
          from: `${prop}: ${value};`,
          to: `@apply ${mappedClass};`,
        })
        decl.replaceWith(postcss.atRule({ name: 'apply', params: mappedClass }))
      } else if (/#|rgba?\(/i.test(value)) {
        addReport({ type: 'EFFECT_REVIEW_REQUIRED', file, loc, value: `${prop}: ${value};` })
      }
      return
    }

    if (/#|rgba?\(/i.test(value)) {
      const result = replaceColorsInCssValue(value, context, file, loc)
      if (result.changed) decl.value = result.value
    }

    // Fix fallback var with token-like invalid fallback e.g. var(--x, text-disable)
    const before = decl.value
    const after = fixVarFallbackToken(before, file, loc)

    if (after !== before) {
      decl.value = after
    }
  })

  return root.toString()
}

function fixVarFallbackToken(value, file, loc) {
  return value.replace(/var\((--[^,]+),\s*((bg|text|border)-[a-z0-9-]+)\)/gi, (match, varName, token) => {
    const fixed = `var(${varName}, var(--${token}))`

    addReport({
      type: 'VAR_FALLBACK_TOKEN_AUTO_FIXED',
      file,
      loc,
      from: match,
      to: fixed,
    })

    return fixed
  })
}

function parseJs(content, file) {
  const plugins = [
    'jsx',
    'typescript',
    'classProperties',
    'objectRestSpread',
    'optionalChaining',
    'nullishCoalescingOperator',
  ]

  return parser.parse(content, {
    sourceType: 'module',
    plugins,
    errorRecovery: true,
  })
}

function isLikelyClassAttribute(name) {
  return name === 'className' || name === 'class' || name === 'contentClassName' || name === 'handlebarClassName'
}

function migrateHexStringLiteral(value, context, file, locLabel) {
  if (file.includes('/assets/icons/')) {
    addReport({ type: 'JS_HEX_REVIEW_REQUIRED', file, loc: locLabel, value })
    return value
  }

  const key = normalizeHex(value)
  if (!/^#[0-9a-f]{6}$/.test(key)) return value

  // In JSX props like fill="#E32321", prefer CSS variable value because fill-primary as a string is invalid there.
  const cssVar = getCssVarByContext(key, context)
  if (!cssVar) {
    addReport({ type: 'JS_HEX_REVIEW_REQUIRED', file, loc: locLabel, value })
    return value
  }

  addReport({ type: 'JS_HEX_STRING_CHANGED_TO_CSS_VAR', file, loc: locLabel, from: value, to: cssVar, context })
  return cssVar
}

function migrateJs(content, file) {
  const ast = parseJs(content, file)

  traverse(ast, {
    JSXAttribute(pathRef) {
      const attrName = pathRef.node.name?.name
      if (!attrName) return

      const loc = `${attrName}:${pathRef.node.loc?.start?.line ?? '?'}`

      if (isLikelyClassAttribute(attrName)) {
        const valueNode = pathRef.node.value

        if (t.isStringLiteral(valueNode)) {
          valueNode.value = migrateClassString(valueNode.value, file, loc)
        }

        if (t.isJSXExpressionContainer(valueNode) && t.isStringLiteral(valueNode.expression)) {
          valueNode.expression.value = migrateClassString(valueNode.expression.value, file, loc)
        }
      }

      if (['fill', 'stroke', 'color'].includes(attrName)) {
        const valueNode = pathRef.node.value
        if (t.isStringLiteral(valueNode) && /^#[0-9a-fA-F]{3,6}$/.test(valueNode.value)) {
          valueNode.value = migrateHexStringLiteral(valueNode.value, 'text', file, loc)
        }
      }
    },

    StringLiteral(pathRef) {
      const node = pathRef.node
      const parent = pathRef.parent
      const loc = `string:${node.loc?.start?.line ?? '?'}`

      if (typeof node.value !== 'string') return

      // Class strings in cn('...'), clsx('...'), classNames('...')
      if (
        t.isCallExpression(parent) &&
        t.isIdentifier(parent.callee) &&
        ['cn', 'clsx', 'classNames'].includes(parent.callee.name)
      ) {
        node.value = migrateClassString(node.value, file, loc)
        return
      }

      // Object property style values: { color: '#3B82F6' }
      if (t.isObjectProperty(parent) && t.isIdentifier(parent.key)) {
        const key = parent.key.name.toLowerCase()
        const context = key.includes('border')
          ? 'border'
          : key.includes('color') || key.includes('fill') || key.includes('stroke')
            ? 'text'
            : 'bg'

        if (/^#[0-9a-fA-F]{3,6}$/.test(node.value)) {
          node.value = migrateHexStringLiteral(node.value, context, file, loc)
        }
      }

      // HTML strings e.g. style="color: #3B82F6"
      if (node.value.includes('style=') && /#[0-9a-fA-F]{3,6}/.test(node.value)) {
        addReport({ type: 'HTML_STRING_STYLE_REVIEW_REQUIRED', file, loc, value: node.value.slice(0, 180) })
      }

      // Data strings e.g. 'bg-red,#BD1A18' are intentionally review-only.
      if (/#[0-9a-fA-F]{3,6}/.test(node.value) && !/^#[0-9a-fA-F]{3,6}$/.test(node.value)) {
        addReport({ type: 'MIXED_STRING_HEX_REVIEW_REQUIRED', file, loc, value: node.value.slice(0, 180) })
      }
    },

    TemplateLiteral(pathRef) {
      const loc = `template:${pathRef.node.loc?.start?.line ?? '?'}`
      const raw = pathRef.node.quasis.map((q) => q.value.raw).join('${...}')

      if (/#[0-9a-fA-F]{3,6}|rgba?\(/.test(raw)) {
        addReport({ type: 'TEMPLATE_COLOR_REVIEW_REQUIRED', file, loc, value: raw.slice(0, 180) })
      }
    },
  })

  return generate(ast, { retainLines: true, jsescOption: { minimal: true } }, content).code
}

function postValidate(content, file) {
  const checks = [
    { type: 'INVALID_BG_BG_ARBITRARY', regex: /bg-\[bg-[^\]]+\]/g },
    { type: 'TOKEN_INSIDE_GRADIENT', regex: /(linear|radial|conic)-gradient\([^;]*(bg|text|border)-[a-z0-9-]+/gi },
    { type: 'REMAINING_HEX', regex: /#[0-9a-fA-F]{3,8}/g },
    { type: 'REMAINING_RGB', regex: /rgba?\(/g },
  ]

  for (const check of checks) {
    let match
    while ((match = check.regex.exec(content))) {
      const line = content.slice(0, match.index).split('\n').length
      addReport({ type: check.type, file, loc: `line:${line}`, value: match[0].slice(0, 160) })
    }
  }
}

function migrateFile(file) {
  // Skip noise files
  if (file.includes('/data/') || file.includes('/mock/') || file.includes('/constants/') || file.includes('index.ts'))
    return

  const before = fs.readFileSync(file, 'utf8')
  let after = before

  try {
    if (isCssFile(file)) after = migrateCss(before, file)
    else if (isJsFile(file)) after = migrateJs(before, file)
  } catch (error) {
    addReport({ type: 'FILE_MIGRATION_ERROR', file, message: error.message })
    return
  }

  postValidate(after, file)

  if (after !== before) {
    addReport({ type: 'FILE_CHANGED', file })
    if (IS_WRITE) fs.writeFileSync(file, after)
  }
}

function main() {
  const files = walk(SRC_DIR)

  for (const file of files) {
    migrateFile(file)
  }

  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2))

  const changedCount = report.filter((item) => item.type === 'FILE_CHANGED').length
  const reviewCount = report.filter((item) => item.type.includes('REVIEW_REQUIRED')).length
  const errorCount = report.filter((item) => item.type.includes('ERROR')).length

  console.log(`✅ Design system migration v2 done in ${MODE} mode`)
  console.log(`Changed files: ${changedCount}`)
  console.log(`Review required: ${reviewCount}`)
  console.log(`Errors: ${errorCount}`)
  console.log(`Report: ${path.relative(ROOT, REPORT_FILE)}`)

  if (!IS_WRITE) {
    console.log('\nDry run only. Re-run with --write to apply changes.')
  }
}

main()
