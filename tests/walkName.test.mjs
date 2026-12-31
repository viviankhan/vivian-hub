// A walk your phone logged takes the name you give your own walks
// (src/lib/walkName.js). Dec 10: the 8:10 PM walk showed as plain "Walk".
import assert from 'node:assert/strict'
import { walkName, loggedTitle, plannedWalk, ownDrive } from '../src/lib/walkName.js'

const day = ['Quick walk with Prince', 'Walk to Bravo Espresso', 'Walk back to work', 'Bus to the lot',
  'Walk Prince + MCAT night walk', 'MCAT morning walk: Dot structures', '7:15 AM — Walk Prince']
assert.equal(walkName(day), 'Walk Prince')
assert.equal(walkName(['Walk to Bravo Espresso', 'Walk back to work', 'MCAT night walk']), null)
assert.equal(walkName([]), null)
assert.equal(walkName(['Walk Prince', 'Sleep Tight']), 'Walk Prince')   // the planned title alone, capital W
assert.equal(loggedTitle('Walk', day), 'Walk Prince')
assert.equal(loggedTitle('Car ride', day), 'Car ride')
assert.equal(loggedTitle('Walk', ['Lunch']), 'Walk')


// Dec 28: "Walk · 10 min" was added under Walk/Jog from the phone's check-ins
// ("there's no way for me to make those first 2 tasks in the app"). A walk the
// phone saw during a planned walk is that walk: no task for it.
const T = (h, m) => new Date(2026, 11, 28, h, m).getTime()
const plan = [
  { id: 'wj', title: 'Walk/Jog', startMs: T(7, 47), endMs: T(8, 17) },
  { id: 'rs', title: 'Rise and Shine', startMs: T(7, 4), endMs: T(7, 45) },
  { id: 'blk', title: 'Morning walk block', startMs: T(7, 0), endMs: T(9, 0), block: true },
  { id: 'err', title: 'Run errands', startMs: T(12, 0), endMs: T(13, 0) },
  { id: 'br', title: 'Brunch', startMs: T(10, 0), endMs: T(11, 0) },
]
assert.equal(plannedWalk({ title: 'Walk', start: T(7, 54), mins: 10 }, plan)?.id, 'wj')      // inside the planned walk
assert.equal(plannedWalk({ title: 'Walk', start: T(8, 10), mins: 10 }, plan)?.id, 'wj')      // more than half inside it
assert.equal(plannedWalk({ title: 'Walk', start: T(8, 14), mins: 10 }, plan), null)          // mostly after it
assert.equal(plannedWalk({ title: 'Walk', start: T(7, 20), mins: 10 }, plan), null)          // Rise and Shine isn't a walk
assert.equal(plannedWalk({ title: 'Walk', start: T(8, 30), mins: 10 }, plan), null)          // a block never counts
assert.equal(plannedWalk({ title: 'Walk', start: T(12, 10), mins: 20 }, plan)?.id, 'err')    // out running errands
assert.equal(plannedWalk({ title: 'Walk', start: T(10, 10), mins: 20 }, plan), null)         // "Brunch" doesn't say run
assert.equal(plannedWalk({ title: 'Bus ride', start: T(7, 54), mins: 10 }, plan), null)      // only walks
assert.equal(plannedWalk({ title: 'Walk', start: T(7, 54), mins: 0 }, plan), null)
assert.equal(plannedWalk({ title: 'Walk', start: T(7, 54), mins: 10 }, []), null)

// Dec 30: "Drive Home" 4:43 PM (115 min) also got a "Car ride" 4:45 PM (116 min).
const car = { title: 'Car ride', start: T(16, 45), mins: 116 }
const drive = { id: 'dh', title: 'Drive Home', startMs: T(16, 43), endMs: T(18, 38), done: true }
assert.equal(ownDrive(car, [drive])?.id, 'dh')
assert.equal(ownDrive(car, [{ ...drive, done: false, openTimer: true, endMs: T(17, 13) }])?.id, 'dh')   // still running, no end time
assert.equal(ownDrive(car, [{ ...drive, done: false }]), null)                                // planned, never done
assert.equal(ownDrive(car, [{ ...drive, endMs: T(16, 50) }]), null)                           // a short drive isn't the whole ride
assert.equal(ownDrive(car, [{ ...drive, startMs: T(16, 0) }]), null)                          // a different start
assert.equal(ownDrive(car, [{ ...drive, title: 'Test drive notes', startMs: T(12, 0), endMs: T(13, 0) }]), null)
assert.equal(ownDrive(car, [{ ...drive, title: 'Dinner' }]), null)
assert.equal(ownDrive({ ...car, title: 'Bus ride' }, [drive]), null)

console.log('walkName: ok')
