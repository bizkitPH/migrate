// The one source of the developer credit. The browser, CLI, editor extension, exported
// converter and release files all read it, and scripts/check-credit.mjs fails the build if
// it is changed, removed or no longer matches LICENSE and NOTICE.
export const credit = {
  project: 'Migrate',
  mascot: 'Migo',
  author: 'John Syte Tiopes',
  year: 2026,
  license: 'MIT',
} as const
export const developedBy = 'Developed by ' + credit.author
