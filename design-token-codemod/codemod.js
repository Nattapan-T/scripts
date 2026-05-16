#!/usr/bin/env node

const path = require('path')
const fs = require('fs')

const { LEGACY_TO_SEMANTIC_MAP, SAFE_FILE_EXTENSIONS, IGNORE_PATH_PATTERNS } = require('./token-mapping')

const { walk, ensureDir, readFile, writeFile, timestamp, replaceWholeToken } = require('./utils')

/* =========================
 * CLI OPTIONS
 * Supports:
 *   node codemod.js
 *   node codemod.js --apply
 *   node codemod.js --mode apply --phase border
 *   node codemod.js --mode=dry-run --phase=text
 * ========================= */

function getArgValue(flagName) {
  const exact = process.argv.find((arg) => arg.startsWith(`--${flagName}=`))
  if (exact) return exact.split('=').slice(1).join('=')

  const idx = process.argv.indexOf(`--${flagName}`)
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1]
  }

  return undefined
}

const modeFromFlag = getArgValue('mode')
const phaseFromFlag = getArgValue('phase')

const options = {
  root: getArgValue('root') || 'src',
  mode: process.argv.includes('--apply') ? 'apply' : modeFromFlag === 'apply' ? 'apply' : 'dry-run',
  phase: phaseFromFlag || 'all',
  reportDir: getArgValue('reportDir') || 'reports/design-token-codemod',
}

/* =========================
 * NORMALIZATION
 * ========================= */

const NORMALIZATION_MAP = {
  'text-text-onbgcolor-default': 'text-text-onbg',
  'border-border-onbgcolor': 'border-border-onbg',
}

/* =========================
 * INVALID TOKEN DETECTOR
 * ========================= */

const INVALID_PATTERNS = [/text-text-text/g, /bg-bg-bg/g, /border-border-border/g]

/* =========================
 * PHASE FILTER
 * ========================= */

function inferPhase(fromToken) {
  if (
    fromToken.startsWith('bg-') ||
    fromToken.includes(' bg-') ||
    fromToken.startsWith('from-') ||
    fromToken.startsWith('to-') ||
    fromToken.startsWith('via-')
  ) {
    return 'background'
  }

  if (fromToken.startsWith('text-')) return 'text'
  if (fromToken.startsWith('border-')) return 'border'
  if (fromToken.startsWith('fill-')) return 'fill'
  if (fromToken.startsWith('stroke-') || fromToken.startsWith('outline-')) return 'outline'

  return 'all'
}

function getMappingsByPhase(entries, phase) {
  if (!phase || phase === 'all') return entries
  return entries.filter(([from]) => inferPhase(from) === phase)
}

/* =========================
 * HELPERS
 * ========================= */

function normalizeTarget(target) {
  return NORMALIZATION_MAP[target] || target
}

function shouldIncludeFile(filePath) {
  return SAFE_FILE_EXTENSIONS.some((ext) => filePath.endsWith(ext))
}

function countDiff(before, after) {
  if (before === after) return 0
  return 1
}

function collectInvalidHits(content, filePath) {
  const hits = []

  for (const pattern of INVALID_PATTERNS) {
    if (pattern.test(content)) {
      hits.push({
        file: filePath,
        pattern: pattern.toString(),
      })
    }
    pattern.lastIndex = 0
  }

  return hits
}

/* =========================
 * MAIN
 * ========================= */

function run() {
  const rootAbs = path.resolve(process.cwd(), options.root)
  const reportAbs = path.resolve(process.cwd(), options.reportDir)

  ensureDir(reportAbs)

  const allMappings = Object.entries(LEGACY_TO_SEMANTIC_MAP)
  const mappings = getMappingsByPhase(allMappings, options.phase)
  const files = walk(rootAbs, IGNORE_PATH_PATTERNS).filter(shouldIncludeFile)

  let totalChanges = 0
  let changedFiles = 0
  const invalidHits = []
  const changedFileList = []

  for (const filePath of files) {
    const content = readFile(filePath)
    let updated = content
    let fileChanged = false

    /* =========================
     * APPLY MAPPING
     * ========================= */
    for (const [from, to] of mappings) {
      const normalizedTo = normalizeTarget(to)
      const replaced = replaceWholeToken(updated, from, normalizedTo)

      const diffCount = countDiff(updated, replaced)
      if (diffCount > 0) {
        totalChanges += diffCount
        updated = replaced
        fileChanged = true
      }
    }

    /* =========================
     * FORCE CLEANUP
     * ========================= */
    const beforeCleanup = updated

    updated = updated
      .replace(/\btext-text-onbgcolor-default\b/g, 'text-text-onbg')
      .replace(/\bborder-border-onbgcolor\b/g, 'border-border-onbg')
      .replace(/\btext-black-light\b/g, 'text-text-secondary')
      .replace(/\bbg-black-light\b/g, 'bg-bg-dark')
      .replace(/\bborder-white-grey\b/g, 'border-grey-light')

    if (beforeCleanup !== updated) {
      totalChanges += 1
      fileChanged = true
    }

    /* =========================
     * INVALID TOKEN DETECT
     * ========================= */
    invalidHits.push(...collectInvalidHits(updated, filePath))

    /* =========================
     * WRITE FILE
     * ========================= */
    if (fileChanged) {
      changedFiles += 1
      changedFileList.push(path.relative(process.cwd(), filePath))

      if (options.mode === 'apply') {
        writeFile(filePath, updated)
      }
    }
  }

  /* =========================
   * REPORT
   * ========================= */
  const stamp = timestamp()
  const jsonReportPath = path.join(reportAbs, `report-${options.mode}-${options.phase}-${stamp}.json`)
  const mdReportPath = path.join(reportAbs, `report-${options.mode}-${options.phase}-${stamp}.md`)

  const report = {
    mode: options.mode,
    phase: options.phase,
    root: options.root,
    filesScanned: files.length,
    filesChanged: changedFiles,
    replacements: totalChanges,
    changedFilesList: changedFileList,
    invalidHits,
  }

  fs.writeFileSync(jsonReportPath, JSON.stringify(report, null, 2), 'utf8')

  const md = [
    '# Design token codemod report',
    '',
    `- Mode: ${options.mode}`,
    `- Phase: ${options.phase}`,
    `- Files scanned: ${files.length}`,
    `- Files changed: ${changedFiles}`,
    `- Replacements: ${totalChanges}`,
    '',
    '## Changed files',
    '',
    ...(changedFileList.length ? changedFileList.map((f) => `- ${f}`) : ['- None']),
    '',
    '## Invalid token patterns',
    '',
    ...(invalidHits.length ? invalidHits.map((hit) => `- ${hit.file} → ${hit.pattern}`) : ['- None']),
    '',
  ].join('\n')

  fs.writeFileSync(mdReportPath, md, 'utf8')

  console.log('\nDesign token codemod completed')
  console.log(`Mode: ${options.mode}`)
  console.log(`Phase: ${options.phase}`)
  console.log(`Files scanned: ${files.length}`)
  console.log(`Files changed: ${changedFiles}`)
  console.log(`Replacements: ${totalChanges}`)
  console.log(`JSON report: ${jsonReportPath}`)
  console.log(`MD report:   ${mdReportPath}`)

  if (invalidHits.length) {
    console.warn('\n⚠️ Invalid token patterns found:')
    invalidHits.forEach((hit) => {
      console.warn(`- ${hit.file} → ${hit.pattern}`)
    })
  }

  console.log('')
}

run()
