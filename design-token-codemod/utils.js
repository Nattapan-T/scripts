const fs = require('fs')
const path = require('path')

function walk(dir, ignorePatterns = []) {
  const results = []
  const entries = fs.readdirSync(dir, { withFileTypes: true })

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)

    if (ignorePatterns.some((pattern) => fullPath.includes(pattern))) {
      continue
    }

    if (entry.isDirectory()) {
      results.push(...walk(fullPath, ignorePatterns))
    } else {
      results.push(fullPath)
    }
  }

  return results
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true })
}

function readFile(filePath) {
  return fs.readFileSync(filePath, 'utf8')
}

function writeFile(filePath, content) {
  fs.writeFileSync(filePath, content, 'utf8')
}

function timestamp() {
  const now = new Date()
  return now.toISOString().replace(/[:.]/g, '-')
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Replace token as whole class-ish unit.
 * Supports:
 * - @apply text-xxx;
 * - hover:text-xxx
 * - className="text-xxx ..."
 * - plain token in strings
 */
function replaceWholeToken(source, from, to) {
  if (from === to) return source

  // ❗️กันยิงซ้ำ prefix
  if (to.includes(from)) return source

  const escaped = escapeRegExp(from)

  const regex = new RegExp(`(?<=^|\\s|:|@apply\\s|\\(|"|')${escaped}(?=\\s|$|;|\\)|"|')`, 'g')

  return source.replace(regex, to)
}

module.exports = {
  walk,
  ensureDir,
  readFile,
  writeFile,
  timestamp,
  replaceWholeToken,
}
