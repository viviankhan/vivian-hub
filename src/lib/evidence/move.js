import { MOVE } from '../scientist.js'

// "Run" is exercise in "Run 5k" and "Run with Ann", not in "Run samples".
export const isMove = (s) => MOVE.test(String(s).replace(/\b(?:re-?)?run(?:ning)?\s+(?!with\b|at\b|in\b|on\b|around\b|by\b|to\b|outside\b|and\b|club\b|home\b|\d)\p{L}+/giu, ''))
