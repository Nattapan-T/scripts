const LEGACY_TO_SEMANTIC_MAP = {
  /*
   * ============================
   * BACKGROUND (ALIGN WITH bg namespace)
   * ============================
   */

  // base
  'bg-default': 'bg-bg',
  'bg-base': 'bg-bg',
  'bg-bg-base': 'bg-bg',

  // soft / light
  'bg-soft-light': 'bg-bg-s-light',
  'bg-grey-soft-light': 'bg-bg-s-light',
  'bg-gray-soft-light': 'bg-bg-s-light',
  'bg-grey': 'bg-bg-s-light',

  'bg-light': 'bg-bg-light',

  // neutral → semantic
  'bg-neutral-white': 'bg-bg',
  'bg-neutral-light': 'bg-bg-light',
  'bg-neutral-soft_light': 'bg-bg-s-light',
  'bg-neutral-soft-light': 'bg-bg-s-light',

  'bg-neutral-gray': 'bg-bg-gray',
  'bg-neutral-gray_light': 'bg-bg-gray-light',
  'bg-neutral-gray-light': 'bg-bg-gray-light',
  'bg-neutral-gray_soft_light': 'bg-bg-gray-s-light',
  'bg-neutral-gray-soft-light': 'bg-bg-gray-s-light',

  'bg-neutral-dark': 'bg-bg-dark',
  'bg-neutral-darker': 'bg-bg-darker',
  'bg-neutral-super_black': 'bg-bg-super-darker',
  'bg-neutral-super-black': 'bg-bg-super-darker',

  // 🔥 fix wrong migration
  'bg-bg-soft': 'bg-bg-s-light',

  // palette
  'bg-red': 'bg-bg-red',
  'bg-red-dark': 'bg-bg-red-dark',
  'bg-red-darker': 'bg-bg-red-darker',
  'bg-red-light': 'bg-bg-red-light',
  'bg-red-soft-light': 'bg-bg-red-s-light',

  'bg-green': 'bg-bg-green',
  'bg-green-dark': 'bg-bg-green-dark',
  'bg-green-darker': 'bg-bg-green-darker',
  'bg-green-light': 'bg-bg-green-light',
  'bg-green-soft-light': 'bg-bg-green-s-light',

  'bg-yellow': 'bg-bg-yellow',
  'bg-yellow-dark': 'bg-bg-yellow-dark',
  'bg-yellow-darker': 'bg-bg-yellow-darker',
  'bg-yellow-light': 'bg-bg-yellow-light',
  'bg-yellow-soft-light': 'bg-bg-yellow-s-light',

  'bg-blue': 'bg-bg-blue',
  'bg-blue-dark': 'bg-bg-blue-dark',
  'bg-blue-darker': 'bg-bg-blue-darker',
  'bg-blue-light': 'bg-bg-blue-light',
  'bg-blue-soft-light': 'bg-bg-blue-s-light',

  // semantic shortcuts
  'bg-primary': 'bg-bg-red',
  'bg-success': 'bg-bg-green',
  'bg-warning': 'bg-bg-yellow',
  'bg-error': 'bg-bg-red',
  'bg-info': 'bg-bg-blue',

  /*
   * ============================
   * TEXT (ALIGN WITH text namespace)
   * ============================
   */

  'text-primary': 'text-text-primary',
  'text-secondary': 'text-text-secondary',
  'text-tertiary': 'text-text-tertiary',
  'text-inverse': 'text-text-inverse',

  // grey fixes
  'text-grey': 'text-text-tertiary',
  'text-gray': 'text-text-tertiary',
  'text-grey-dark-pink': 'text-text-error',

  // neutral
  'text-neutral-light': 'text-text-light-gray',
  'text-neutral-gray': 'text-text-tertiary',
  'text-neutral-gray_light': 'text-text-light-gray',
  'text-neutral-gray-light': 'text-text-light-gray',
  'text-neutral-dark': 'text-text-secondary',
  'text-neutral-darker': 'text-text-tertiary-darker',

  // semantic
  'text-primary-darker': 'text-text-primary-darker',
  'text-secondary-darker': 'text-text-secondary-darker',
  'text-tertiary-darker': 'text-text-tertiary-darker',

  'text-error': 'text-text-error',
  'text-error-darker': 'text-text-error-darker',
  'text-warning': 'text-text-warning',
  'text-warning-darker': 'text-text-warning-darker',
  'text-success': 'text-text-success',
  'text-success-darker': 'text-text-success-darker',
  'text-info': 'text-text-info',
  'text-info-darker': 'text-text-info-darker',

  'text-disable': 'text-disable',

  // on bg
  'text-on-bg-color': 'text-text-onbg',
  'text-text-onbgcolor-default': 'text-text-onbg',

  // fix
  'text-black-light': 'text-text-secondary',
  'text-black': 'text-text-primary',

  /*
   * ============================
   * BORDER (ALIGN WITH border namespace)
   * ============================
   */

  // semantic
  'border-primary': 'border-border-primary',
  'border-secondary': 'border-border-secondary',
  'border-tertiary': 'border-border-tertiary',

  // base
  'border-white': 'border-border-onbg',
  'border-neutral-white': 'border-border-onbg',

  // neutral
  'border-neutral': 'border-border-tertiary',
  'border-neutral-gray': 'border-border-tertiary',
  'border-grey': 'border-border-tertiary',
  'border-gray': 'border-border-tertiary',

  // light → secondary
  'border-neutral-light': 'border-border-secondary',
  'border-neutral-gray_light': 'border-border-secondary',
  'border-neutral-gray-light': 'border-border-secondary',
  'border-grey-light': 'border-border-secondary',
  'border-gray-light': 'border-border-secondary',

  // soft → disable
  'border-neutral-soft_light': 'border-border-disable',
  'border-neutral-soft-light': 'border-border-disable',
  'border-grey-soft-light': 'border-border-disable',
  'border-gray-soft-light': 'border-border-disable',

  // dark
  'border-black': 'border-border-secondary',
  'border-black-light': 'border-border-secondary',

  // state
  'border-error': 'border-border-error',
  'border-warning': 'border-border-warning',
  'border-success': 'border-border-success',
  'border-info': 'border-border-info',

  // accent (IMPORTANT)
  'border-red-dark': 'border-border-accent-red-dark',

  // special
  'border-on-bg-color': 'border-border-onbg',

  'border-border-onbgcolor': 'border-border-onbg',

  // dashed
  'border-dashed border-grey-light': 'border-dashed border-border-secondary',
  'border-dashed border-grey': 'border-dashed border-border-tertiary',

  // legacy fix
  'border-white-grey': 'border-grey-light',

  /*
   * ============================
   * MISC FIXES
   * ============================
   */

  'bg-black-light': 'bg-bg-dark',
  'bg-black': 'bg-bg-dark',

  'border-green': 'border-border-success',
}

const SAFE_FILE_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx', '.css', '.module.css']
const IGNORE_PATH_PATTERNS = ['__snapshots__', 'node_modules', '.next', 'dist', 'build', 'coverage']

module.exports = {
  LEGACY_TO_SEMANTIC_MAP,
  SAFE_FILE_EXTENSIONS,
  IGNORE_PATH_PATTERNS,
}
