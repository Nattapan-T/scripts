# Design Token Codemod

## Modes

- `scan` : scan only, report only
- `dry-run` : simulate replacements, no file writes
- `apply` : write replacements to files

## Phases

- `all`
- `background`
- `text`
- `border`
- `fill`
- `outline`

## Examples

```bash
node scripts/design-token-codemod/codemod.js --mode scan --phase all
node scripts/design-token-codemod/codemod.js --mode dry-run --phase text
node scripts/design-token-codemod/codemod.js --mode apply --phase text
node scripts/design-token-codemod/codemod.js --mode dry-run --phase all --include components/home,components/layout
```
