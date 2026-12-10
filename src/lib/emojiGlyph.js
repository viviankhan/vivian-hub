// Bloom draws its pictures from one filled icon set. Older saved data and a few
// lists still hold plain emojis; this maps each one to the Bloom icon that means
// the same thing, so the app never shows a phone's own emoji where an icon goes.

const MAP = {
  '✨':'sparkles', '📥':'inbox', '📁':'folder', '🗂':'folder', '📍':'pin', '💊':'capsule', '▶':'play', '📋':'clipboard',
  '⬇':'download', '⬆':'upload', '📷':'camera', '💭':'thought', '📌':'pushpin', '🧷':'paperclip', '🎨':'palette', '🌙':'moon',
  '⏱':'timer', '🗓':'calendar', '📅':'calendar', '📱':'phoneIphone', '⚠':'alert', '☑':'todo', '☀':'sun', '⏰':'alarm',
  '⏭':'skipNext', '⏮':'skipPrev', '⏹':'stop', '🧠':'brain', '🚶':'walk', '🚲':'bike', '🚗':'car', '🚌':'bus', '🚆':'train',
  '🗑':'bin', '🔥':'flame', '🔔':'bell', '📚':'book', '📄':'file', '🗒':'note', '📝':'pencil', '💼':'briefcase', '💧':'droplet',
  '🏃':'run', '🍽':'utensils', '↩':'undo', '↗':'openNew', '⤵':'subdirectory', '🤝':'handshake', '🛒':'cart', '🛁':'bath',
  '🎉':'party', '🎯':'target', '🎧':'headphones', '🎟':'ticket', '🎹':'piano', '🏠':'house', '🔎':'search', '🔍':'search',
  '🔁':'repeat', '📵':'noPhone', '📈':'chartLine', '💤':'sleepZ', '⭐':'star', '❤':'heart', '⚙':'settings', '🌐':'web',
  '🪥':'toothbrush', '🩺':'stethoscope', '🩸':'bloodDrop', '🧬':'dna', '🧫':'petri', '🧪':'testtube', '⚗':'flaskRound',
  '🥼':'labcoat', '🥽':'goggles', '👓':'roundglasses', '💉':'syringe', '🌡':'thermometer', '⚛':'atom', '🔭':'telescope',
  '🔬':'microscope', '🦠':'microbe', '🧘':'meditation', '☕':'coffee', '🕘':'clock', '🌸':'flower', '🌷':'flowerTulip',
  '🌻':'sunflower', '🌼':'flower', '🌺':'flower', '💐':'flower', '💮':'flower', '🌱':'sprout', '🌿':'leaf', '🍃':'leaf',
  '🍂':'leaf', '🍁':'leaf', '🌳':'tree', '🪴':'plant2', '❄':'snow', '🌨':'snow', '⛄':'snowman', '☁':'cloud', '🍄':'mushroom',
  '🫶':'heart', '☘':'clover', '🌰':'leaf', '📞':'phone', '✉':'mail', '📧':'mail', '🎵':'musicNote', '🎶':'musicNote',
  '🍳':'pan', '🧹':'broom', '🧺':'laundry', '🐶':'dog', '🐕':'dog', '🐱':'cat', '🌧':'rain', '🍕':'pizza', '🎂':'cake',
  '🎁':'gift', '💰':'dollar', '💵':'dollar', '💳':'creditcard', '📖':'bookOpen', '✏':'pencil', '🖊':'pen', '🎓':'gradcap',
  '✈':'plane', '🚇':'subway', '🏋':'dumbbell', '🚴':'bike', '🏊':'swim', '🥗':'salad', '🍎':'apple', '🍷':'wine', '🍺':'beer',
  '🍸':'cocktail', '🥂':'whiskey', '☎':'phone', '💬':'chat', '🗨':'chat', '💡':'bulb', '🏆':'trophy', '✅':'check', '✔':'check',
  '❌':'closeCircle', '⏳':'hourglass', '⌛':'hourglass', '📊':'chart', '📆':'calendar', '🖥':'monitor', '💻':'laptop',
}

// Strip the invisible style marks and skin-tone or gender joins that ride along
// with an emoji, so '☀️' and '☀' find the same icon.
function base(e) {
  return String(e).replace(/[︎️‍♀♂]|\uD83C[\uDFFB-\uDFFF]/g, '').trim()
}

// The Bloom icon id for an emoji, or '' when there isn't one.
export function emojiGlyphId(e) {
  if (!e) return ''
  const b = base(e)
  return MAP[b] || MAP[Array.from(b)[0]] || ''
}

// For tests/icons.test.mjs
export const EMOJI_MAP_FOR_TESTS = MAP
