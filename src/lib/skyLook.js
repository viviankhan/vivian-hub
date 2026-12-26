// src/lib/skyLook.js
// The colours and weather of a painted sky (components/LiveSky.jsx), from what is
// really outside: where the sun is and what the forecast says.
//   skyLook({ sun, phase, kind, heavy, windy }) → numbers for the painter, and
//   whether words on it should be light or dark.
// Pure: tests/skyLook.test.mjs.
const LOOK = {
  //        top        middle     low        cloud lit  cloud shade
  clear:  ['#4f9bdc', '#9fd0f2', '#ffe9cc', '#ffffff', '#b4cdea'],
  gold:   ['#5b83c9', '#c9a9d2', '#ffc795', '#fff0dc', '#a98cbd'],
  dawn:   ['#2c3a78', '#a873ae', '#ffae82', '#ffc3a6', '#5a4c8e'],
  cloudy: ['#7f9abf', '#b3c3db', '#f0dfd6', '#fdf8f3', '#8a9bbd'],
  fog:    ['#a9b9c9', '#c9d2da', '#ece4dd', '#f4f2ee', '#b3bfcb'],
  snow:   ['#93a9cf', '#c3d0e8', '#f3e6ee', '#ffffff', '#a3b3d3'],
  rain:   ['#33486b', '#5d7595', '#96a3b5', '#93a5bd', '#33445f'],
  storm:  ['#262f52', '#4d5379', '#8d86a0', '#7f83a8', '#242a48'],
  night:  ['#080c28', '#1c2355', '#4d4583', '#6d72ad', '#141a40'],
}
const WET = { rain: 'rain', ice: 'rain', storm: 'storm', snow: 'snow' }
export function skyLook({ sun = 40, phase = 'day', kind = 'clear', heavy = false, windy = false } = {}) {
  const grey = kind === 'cloudy' || kind === 'fog' || !!WET[kind]
  const name = phase === 'night' ? 'night' : phase === 'twilight' ? 'dawn' : WET[kind] || (kind === 'fog' ? 'fog' : grey ? 'cloudy' : sun < 9 ? 'gold' : 'clear')
  return {
    name, colors: LOOK[name],
    cover: grey ? (phase === 'day' ? .78 : .6) : kind === 'partly' ? .5 : .14,
    fog: kind === 'fog' ? 1 : kind === 'snow' ? .35 : 0,
    rain: kind === 'rain' || kind === 'ice' || kind === 'storm' ? (heavy ? 1 : .7) : 0, snow: kind === 'snow' ? (heavy ? 1 : .75) : 0,
    stars: phase === 'night' ? (grey ? .45 : 1) : phase === 'twilight' ? .28 : 0,
    sunOn: phase === 'day' ? (grey ? .35 : 1) : 0, wind: windy ? 2.2 : 1,
    ink: ['night', 'dawn', 'rain', 'storm'].includes(name) ? 'light' : 'dark',
  }
}
// How far up the picture the sun or moon sits, 0 bottom to 1 top.
export const skyHeight = (deg) => .24 + Math.min(1, Math.max(0, deg) / 55) * .62
