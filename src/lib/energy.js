// src/lib/energy.js
// The energy you logged with a mood, or null when you didn't. Until Dec 24 a
// slider left alone was saved as 3, the same as choosing the middle. Those
// can't be told apart, so an old exact 3 is read as not answered. A 3 you
// choose now is saved with energyPicked.
export const energyOf = (c) => { const v = Number(c?.energy); return !(v >= 1 && v <= 5) || (v === 3 && !c.energyPicked) ? null : v }
export const energyToSave = (v) => (v == null ? {} : { energy: Math.round(v * 10) / 10, energyPicked: true })
