// The small good things the blob asks about (src/lib/joy.js).
import { subjectOf, gladIn, joyful, nextJoy, pictureLike } from '../src/lib/joy.js'
let bad = 0, n = 0; const ok = (name, c, got) => { n++; if (!c) { bad++; console.log('  FAIL', name, got ?? '') } }
const at = (d, h = 12) => new Date(2026, 11, d, h).getTime(), iso = (d, h) => new Date(at(d, h)).toISOString()
for (const t of ['The sky was so pretty', 'I love my cat', 'Lunch with Mara was fun', 'Pretty lights downtown', 'My painting is beautiful', 'laughed so hard 😂', 'Best night 💕']) ok(`glad: ${t}`, gladIn(t), t)
for (const t of ['Lunch', 'I’m pretty tired', 'so pretty bad', 'It was not fun', 'I didn’t love it', 'Buy cute socks', 'I love him but I miss him', 'Beautiful funeral', 'I would love to go', 'Can’t wait, so happy', 'I used to love this', 'Bloom development is not going as well as I hoped.', 'Is this cute?', 'It was good']) ok(`not glad: ${t}`, !gladIn(t), gladIn(t))
ok('good is enough with a good mood', gladIn('It was good', true) === 'It was good')
ok('only the happy sentence is quoted', gladIn('Went to lab. The sunset was gorgeous. Then home.') === 'The sunset was gorgeous.')
const J = { journal: [{ id: 'j', at: iso(14), text: 'The snow was beautiful' }] }, ask = (o) => nextJoy({ ...J, now: at(15, 12), ...o })
ok('a journal thought', ask()?.key === 'joy:journal:j' && ask().quote === 'The snow was beautiful')
ok('a sticky note, a check-in, a task’s note, a song', ['sticky', 'mood', 'task', 'song'].every((k, i) => joyful([{ thoughts: [{ id: 't', createdAt: iso(14), text: 'I love this view' }] }, { checkins: [{ id: 'c', ts: iso(14), mood: 5, note: 'Good lunch' }] },
  { notes: { '2026-12-14_x': { date: '2026-12-14', taskId: 'x', title: 'Walk', text: 'So fun', at: iso(14) } } }, { feels: [{ key: 's', artist: 'A', track: 'B', at: at(14), stars: 5 }] }][i])[0]?.from === k))
ok('not with a low mood or a heavy feeling, or a to-do, or an answer', !joyful({ checkins: [{ id: 'c', ts: iso(14), mood: 2, note: 'Fun lunch' }, { id: 'd', ts: iso(14), mood: 4, emotions: ['sadness'], note: 'Fun lunch' }, { id: 'e', ts: iso(14), mood: 5, note: 'Fun', eventKey: 'joy:journal:j' }], thoughts: [{ id: 't', createdAt: iso(14), text: 'Love this', scheduled: true }] }).length)
const pic = { journal: [{ id: 'p', at: iso(14), text: '', photos: ['ph1'] }] }
ok('a picture alone, once it looks like one', !ask(pic) && !ask({ ...pic, looks: { ph1: false } }) && ask({ ...pic, looks: { ph1: true } })?.photos[0] === 'ph1')
ok('a picture alone on a task isn’t enough', !joyful({ notes: { '2026-12-14_x': { date: '2026-12-14', title: 'Walk', photos: ['a'], at: iso(14) } } }).length)
ok('not right away, nor weeks later', !ask({ now: at(14, 13) }) && !ask({ now: at(26, 12) }))
ok('not in the middle of something, late, or after a low mood', !ask({ plan: [{ s: at(15, 11), e: at(15, 13) }] }) && !ask({ now: at(15, 23) }) && !ask({ checkins: [{ id: 'c', ts: iso(15, 10), mood: 1 }] }))
ok('each one once', !ask({ asked: { 'joy:journal:j': { at: at(14, 20), answered: at(14, 20) } }, now: at(18) }))
ok('it stays up for its hour', ask({ asked: { 'joy:journal:j': { at: at(15, 12) } }, now: at(15, 12) + 60000 })?.id === 'j')
const other = (d, x = {}) => ({ [`joy:journal:o${d}`]: { at: at(d), ...x } })
ok('one question a day', !ask({ asked: { 'went:x': { at: at(15, 9) } } }))
ok('every other day, further apart when left alone', !ask({ asked: other(14) }) && !ask({ asked: other(13) }) && ask({ asked: other(13, { answered: at(13) }) }) && ask({ asked: other(11) }) && !ask({ asked: { ...other(11), ...other(8), ...other(5) } }))
for (const [t, w] of [['Dinner with Mara was so fun', 'Mara'], ['The snow on the trees was beautiful', 'snow'], ['I love my cat', 'your cat'], ['The sky was so pretty', 'the sky'], ['Gorgeous sunset', 'sunsets'], ['This made my day', ''], ['So happy', '']]) ok(`about: ${t}`, subjectOf(t) === w, subjectOf(t))
{ const two = { journal: [{ id: 'a', at: iso(14), text: 'I love my cat' }, { id: 'b', at: iso(13), text: 'The snow was beautiful' }, { id: 'c', at: iso(5), text: 'I love snow' }] }
  ok('what keeps coming up is asked first', ask(two)?.id === 'b' && ask(two).seen.n === 2)
  ok('answered about it, it moves on', ask({ ...two, asked: { 'joy:journal:z': { at: at(10), answered: at(10), about: 'snow' } } })?.id === 'a')
  ok('a place closed twice is left alone', !ask({ ...two, asked: { 'joy:journal:y': { at: at(1), closed: at(1) }, 'joy:journal:z': { at: at(2), closed: at(2) } } })) }
const px = (f) => Uint8ClampedArray.from({ length: 48 * 48 * 4 }, (_, i) => f(i >> 2)[i % 4])
ok('a photo looks like a picture, a page doesn’t', pictureLike(px(i => [200 - i % 90, 90 + (i >> 6) * 3, 60 + i % 50, 255])) && !pictureLike(px(i => i % 7 ? [250, 250, 250, 255] : [20, 20, 20, 255])))
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
