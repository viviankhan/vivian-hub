// missing() from lib/coverage.js, kept up to date on screen.
import { useSyncExternalStore } from 'react'
import { missing, onCoverage, coverageVersion } from './coverage.js'
export function useMissing(...names) {
  useSyncExternalStore(onCoverage, coverageVersion)
  return missing(names)
}
// What a page says in place of a pattern.
export const MISSING_TITLE = 'Some records haven’t loaded yet.'
export const MISSING_LINE = 'Bloom will wait before looking for patterns.'
