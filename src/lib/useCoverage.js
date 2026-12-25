// missing() from lib/coverage.js, kept up to date on screen.
import { useSyncExternalStore } from 'react'
import { missing, onCoverage, coverageVersion } from './coverage.js'
export function useMissing(...names) {
  useSyncExternalStore(onCoverage, coverageVersion)
  return missing(names)
}
// What a page says in place of a pattern.
export const MISSING_TITLE = 'Some of your records haven’t loaded.'
export const MISSING_LINE = 'Bloom isn’t looking for patterns until they have.'
