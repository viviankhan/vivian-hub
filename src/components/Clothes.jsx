// Clothes, drawn as soft paper-and-fabric cut-outs in the theme's own colours.
//   Garment  one piece
//   Outfit   the whole look, laid out corner to corner and overlapping, the way
//            you'd put clothes on the bed the night before
import { useId } from 'react'
import { cutOf, piecesOf } from '../lib/wardrobe.js'

const mix = (a, n, b) => `color-mix(in srgb, ${a} ${n}%, ${b})`
// Each piece's own colour, so an outfit goes together and nothing is one flat shade.
export const TINT = {
  coat: mix('var(--forest)', 78, '#7fa3ad'), jacket: mix('var(--lavender)', 72, '#7d86b4'), raincoat: mix('var(--sea)', 62, '#f2cf74'), sweater: mix('var(--peach)', 34, '#fbf1e4'),
  longsleeve: mix('var(--lavender)', 48, '#fdf9f7'), tee: mix('var(--sea)', 34, '#ffffff'), trousers: mix('var(--forest)', 46, '#6d7fa6'), shorts: mix('var(--peach)', 40, '#e9d3b4'), skirt: mix('var(--lavender)', 70, '#c79bb8'),
  dress: mix('var(--peach)', 70, '#f6c9cf'), boots: mix('var(--peach)', 34, '#8a5f4c'), rainboots: mix('var(--sea)', 50, '#f0c35c'), shoes: mix('var(--peach)', 18, '#fbf7f1'), sandals: mix('var(--peach)', 40, '#b98560'),
  hat: mix('var(--peach)', 82, '#e58f7e'), gloves: mix('var(--peach)', 82, '#e58f7e'), scarf: mix('var(--lavender)', 74, '#a58fc9'), umbrella: mix('var(--teal)', 66, '#9fd3dc'), sunglasses: mix('var(--forest)', 60, '#3b3550'), sunhat: mix('var(--peach)', 20, '#f0dcae'), sunscreen: mix('var(--sea)', 26, '#ffffff'),
}
const two = (g) => <>{g}<g transform="translate(200 0) scale(-1 1)">{g}</g></>
// u: ids. b: the cloth, s: a soft shadow on it, l: light on it, e: its darker shade, k: knitted.
const ART = {
  coat: ({ b, b2, s, l, e, line, dot }) => <>
    {two(<><path {...b2} d="M54 44C38 52 32 78 25 128L20 158Q31 167 44 162L58 104Z" /><path {...s} d="M50 74C48 100 44 130 40 162L44 162L60 100Z" /></>)}
    <path {...b} d="M76 30C62 35 52 39 47 48L51 104C47 134 44 160 42 186Q100 197 158 186C156 160 153 134 149 104L153 48C148 39 138 35 124 30L100 56Z" />
    <path {...s} d="M51 104C49 134 45 162 42 186Q62 190 74 191C66 162 62 132 60 104ZM112 116C116 144 118 168 118 192Q142 190 158 186C154 160 151 134 149 108Z" />
    <path {...l} d="M60 44C56 62 58 82 60 100L68 100C64 80 64 60 70 42Z" />
    <path {...s} d="M100 58V192L108 192V70Z" />
    <path {...e} d="M49 104Q100 113 151 104L152 116Q100 125 48 116Z" /><rect {...line} x="91" y="106" width="19" height="16" rx="4" />
    <path {...b2} d="M78 26C70 36 62 48 57 62L71 68L66 77L99 108L100 58Z" /><path {...b2} d="M122 26C130 36 138 48 143 62L129 68L134 77L101 108L100 58Z" />
    <path {...s} d="M71 68L66 77L99 108L99 98ZM129 68L134 77L101 108L101 98Z" /><path {...b} d="M77 25Q100 40 123 25L127 34Q100 56 73 34Z" />
    <g {...dot}><circle cx="86" cy="92" r="3.6" /><circle cx="114" cy="92" r="3.6" /><circle cx="86" cy="134" r="3.6" /><circle cx="114" cy="134" r="3.6" /><circle cx="86" cy="156" r="3.6" /><circle cx="114" cy="156" r="3.6" /></g>
    <path {...line} d="M58 138L76 142M142 138L124 142" />
  </>,
  jacket: ({ b, b2, s, l, e, line, dot }) => <>
    {two(<><path {...b2} d="M56 46C40 54 34 78 28 118L24 142Q34 150 46 146L60 100Z" /><path {...e} d="M25 134Q35 142 48 137L46 148Q34 152 23 145Z" /></>)}
    <path {...b} d="M76 34C62 38 53 42 49 50L52 100L50 150Q100 158 150 150L148 100L151 50C147 42 138 38 124 34L100 50Z" />
    <path {...s} d="M52 100L50 150Q66 153 78 154C68 136 62 118 60 96ZM112 90C116 114 118 134 118 155Q136 153 150 150L148 96Z" /><path {...l} d="M62 48C58 64 60 84 62 98L70 98C67 80 67 62 72 46Z" />
    <path {...e} d="M50 142Q100 150 150 142L150 154Q100 163 50 154Z" /><path {...line} d="M100 52V156M64 80H86V98L75 103L64 98ZM114 80H136V98L125 103L114 98ZM60 66Q80 72 98 70M140 66Q120 72 102 70" />
    <path {...b2} d="M76 30Q100 46 124 30L132 50L114 64L100 50L86 64L68 50Z" /><g {...dot}><circle cx="105" cy="78" r="2.8" /><circle cx="105" cy="100" r="2.8" /><circle cx="105" cy="122" r="2.8" /><circle cx="75" cy="86" r="2.2" /><circle cx="125" cy="86" r="2.2" /></g>
  </>,
  raincoat: ({ b, b2, s, l, e, line, dot }) => <>
    {two(<path {...b2} d="M58 58C42 64 36 90 28 132L24 154Q35 162 48 158L62 112Z" />)}
    <path {...b2} d="M100 12C70 12 62 38 70 62Q100 78 130 62C138 38 130 12 100 12Z" /><path {...e} d="M100 26C82 26 78 44 82 60Q100 70 118 60C122 44 118 26 100 26Z" />
    <path {...b} d="M74 54C62 56 54 60 52 66L54 112L44 178Q100 190 156 178L146 112L148 66C146 60 138 56 126 54L100 76Z" />
    <path {...s} d="M54 112L44 178Q62 183 76 184C66 158 62 134 62 108ZM114 110C118 138 120 162 120 184Q142 182 156 178L146 108Z" /><path {...l} d="M64 66C61 82 62 98 64 110L72 110C70 94 70 78 74 64Z" />
    <path {...line} d="M100 78V186M58 136L82 141M142 136L118 141" /><g {...dot}><circle cx="106" cy="92" r="3.2" /><circle cx="106" cy="116" r="3.2" /><circle cx="106" cy="140" r="3.2" /><circle cx="106" cy="164" r="3.2" /></g>
    <path {...line} d="M88 70V92M112 70V86" />
  </>,
  sweater: ({ b, b2, s, l, e, knit, line }) => <>
    {two(<><path {...b2} d="M58 50C42 56 34 84 27 124L23 148Q35 157 49 152L64 104Z" /><path {...knit} d="M58 50C42 56 34 84 27 124L23 148Q35 157 49 152L64 104Z" /><path {...e} d="M24 136Q36 145 52 140L48 156Q34 160 21 152Z" /></>)}
    <path {...b} d="M74 40C62 43 54 47 51 54L55 104L52 160Q100 169 148 160L145 104L149 54C146 47 138 43 126 40Q100 58 74 40Z" /><path {...knit} d="M74 40C62 43 54 47 51 54L55 104L52 160Q100 169 148 160L145 104L149 54C146 47 138 43 126 40Q100 58 74 40Z" />
    <path {...s} d="M55 104L52 158Q66 162 80 163C68 142 62 122 60 100ZM112 100C116 124 118 144 118 164Q136 162 148 158L145 100Z" /><path {...l} d="M63 52C60 70 62 88 64 100L74 100C71 82 71 66 76 50Z" />
    <path {...e} d="M53 150Q100 159 147 150L148 163Q100 172 52 163Z" /><path {...line} strokeDasharray="1.5 6" d="M54 157Q100 166 146 157" /><path {...e} d="M72 38Q100 60 128 38L132 48Q100 74 68 48Z" />
    <g {...line} strokeWidth="2" opacity=".42">{[78, 100, 122].map(x => <path key={x} d={`M${x} 80l-6 9l6 9l-6 9l6 9l-6 9l6 9M${x} 80l6 9l-6 9l6 9l-6 9l6 9l-6 9`} />)}</g>
  </>,
  longsleeve: ({ b, b2, s, l, e, line }) => <>
    {two(<><path {...b2} d="M60 48C44 54 37 82 31 122L28 148Q38 155 49 151L64 100Z" /><path {...s} d="M54 80C52 106 48 130 45 152L49 151L64 100Z" /></>)}
    <path {...b} d="M76 40C64 43 57 46 54 52L58 104L55 162Q100 170 145 162L142 104L146 52C143 46 136 43 124 40Q100 62 76 40Z" />
    <path {...s} d="M58 104L55 162Q68 165 80 166C70 144 64 122 62 100ZM112 104C116 126 118 146 118 167Q134 165 145 162L142 104Z" /><path {...l} d="M66 52C63 70 64 88 66 100L76 100C73 82 73 66 78 52Z" />
    <path {...line} d="M75 41Q100 66 125 41M57 156Q100 164 143 156" />
  </>,
  tee: ({ b, b2, s, l, line }) => <>
    {two(<path {...b2} d="M62 46C46 50 32 66 24 86L48 104L64 84Z" />)}
    <path {...b} d="M76 40C64 43 58 46 54 52L58 100L56 158Q100 166 144 158L142 100L146 52C142 46 136 43 124 40Q100 64 76 40Z" />
    <path {...s} d="M58 100L56 158Q70 161 82 162C70 140 64 118 62 96ZM112 104C116 126 118 144 118 163Q134 161 144 158L142 104Z" /><path {...l} d="M67 52C64 70 65 88 67 100L77 100C74 82 74 66 79 52Z" />
    <path {...line} d="M75 41Q100 69 125 41M29 84L50 99M171 84L150 99" />
  </>,
  trousers: ({ b, s, l, e, line, dot }) => <>
    <path {...b} d="M62 24H138C144 70 150 126 152 182Q136 188 116 184L102 84L98 84L84 184Q64 188 48 182C50 126 56 70 62 24Z" /><path {...s} d="M98 84L84 184Q76 186 70 186C78 150 84 110 84 70ZM138 60C142 104 146 146 146 184L152 182C150 126 146 90 142 52Z" /><path {...l} d="M66 44C61 90 58 130 56 170L64 170C67 130 70 90 74 44Z" />
    <path {...e} d="M62 22H138L139 36H61Z" /><path {...line} d="M100 36V74M66 42Q70 56 60 62M134 42Q130 56 140 62" /><g {...dot}><circle cx="100" cy="29" r="3" /></g>
  </>,
  // The cuts (lib/wardrobe.js CUTS).
  turtleneck: ({ b, b2, s, l, e, line }) => <>
    {two(<><path {...b2} d="M62 50C46 56 39 84 31 126L26 164Q35 171 46 167L64 104Z" /><path {...s} d="M54 84C52 112 46 142 42 168L46 167L64 104Z" /><path {...line} d="M28 156Q38 162 48 159" /></>)}
    <path {...b} d="M78 42C66 45 59 48 56 54L60 104L56 166Q100 174 144 166L140 104L144 54C141 48 134 45 122 42Q100 56 78 42Z" />
    <path {...s} d="M60 104L56 166Q68 169 80 170C70 146 65 124 63 100ZM112 104C116 128 118 150 118 171Q134 169 144 166L140 104Z" /><path {...l} d="M68 54C65 72 66 90 68 102L77 102C74 84 74 68 79 54Z" />
    <path {...line} d="M58 160Q100 168 142 160" />
    <path {...b} d="M80 20Q100 13 120 20L124 48Q100 62 76 48Z" /><path {...s} d="M104 16Q114 17 120 20L124 48Q115 53 106 55Z" /><path {...e} d="M79 24Q100 34 121 24L123 40Q100 52 77 40Z" /><path {...line} d="M77 41Q100 53 123 41M88 29V44M100 31V47M112 29V44" />
  </>,
  buttonup: ({ b, b2, s, l, e, line, dot }) => <>
    {two(<><path {...b2} d="M60 46C44 52 37 82 31 122L27 154Q37 161 49 157L64 100Z" /><path {...e} d="M29 140Q40 146 52 143L49 157Q37 161 27 154Z" /></>)}
    <path {...b} d="M78 36C64 40 57 44 54 50L58 104L54 162Q76 174 100 168Q124 174 146 162L142 104L146 50C143 44 136 40 122 36L100 52Z" />
    <path {...s} d="M58 104L54 162Q68 170 80 170C70 146 64 122 62 100ZM112 104C116 126 118 146 118 170Q134 169 146 162L142 104Z" /><path {...l} d="M64 52C61 70 62 88 64 100L74 100C71 82 71 66 76 50Z" />
    <path {...line} d="M94 54V168M106 54V168M114 82H134V100Q124 106 114 100Z" /><g {...dot}>{[70, 92, 114, 136, 156].map(y => <circle key={y} cx="100" cy={y} r="2.4" />)}</g>
    <path {...e} d="M80 30Q100 38 120 30L130 46L112 62L100 48L88 62L70 46Z" /><path {...line} d="M100 48L88 62L70 46M100 48L112 62L130 46" />
  </>,
  hoodie: ({ b, b2, s, l, e, line }) => <>
    {two(<><path {...b2} d="M58 52C40 58 33 86 26 126L22 152Q34 161 49 156L64 106Z" /><path {...e} d="M23 142Q36 150 52 145L48 160Q34 164 21 156Z" /></>)}
    <path {...b2} d="M100 12C74 12 62 32 66 54Q100 78 134 54C138 32 126 12 100 12Z" /><path {...e} d="M100 24C84 24 78 38 80 52Q100 68 120 52C122 38 116 24 100 24Z" />
    <path {...b} d="M72 44C60 47 53 50 50 56L54 106L51 162Q100 171 149 162L146 106L150 56C147 50 140 47 128 44Q118 58 100 62Q82 58 72 44Z" />
    <path {...s} d="M54 106L51 162Q66 165 80 166C68 144 62 124 59 102ZM112 104C116 128 118 146 118 167Q136 165 149 162L146 104Z" /><path {...l} d="M62 56C59 74 61 92 63 104L73 104C70 86 70 70 75 54Z" />
    <path {...e} d="M52 152Q100 161 148 152L149 165Q100 174 51 165Z" /><path {...line} d="M74 116H126L138 146Q100 154 62 146ZM90 70V96M110 70V92" />
  </>,
  cardigan: ({ b, b2, s, l, e, knit, line, dot }) => <>
    {two(<><path {...b2} d="M58 50C42 56 34 84 27 124L23 152Q35 160 49 155L64 104Z" /><path {...knit} d="M58 50C42 56 34 84 27 124L23 152Q35 160 49 155L64 104Z" /><path {...e} d="M24 140Q36 148 52 143L48 158Q34 162 21 154Z" /></>)}
    <path {...e} d="M76 38Q100 48 124 38L100 104Z" />
    <path {...b} d="M76 38C62 42 54 46 51 54L55 104L52 166Q78 172 104 170V106ZM124 38C138 42 146 46 149 54L145 104L148 166Q126 171 104 170L98 106Z" /><path {...knit} d="M76 38C62 42 54 46 51 54L55 104L52 166Q78 172 104 170V106ZM124 38C138 42 146 46 149 54L145 104L148 166Q126 171 104 170L98 106Z" />
    <path {...s} d="M55 104L52 166Q66 169 80 170C68 146 62 124 60 100ZM116 104C120 128 122 146 122 169Q138 168 148 166L145 100Z" /><path {...l} d="M63 52C60 70 62 88 64 100L74 100C71 82 71 66 76 50Z" />
    <path {...line} strokeWidth="6" d="M77 40L101 106V168M123 40L101 106" /><g {...dot}>{[114, 134, 154].map(y => <circle key={y} cx="101" cy={y} r="3.4" />)}</g><path {...line} d="M64 132H88M116 132H138" />
  </>,
  tank: ({ b, s, l, line }) => <>
    <path {...b} d="M70 28H82Q84 66 100 68Q116 66 118 28H130Q130 62 146 78L144 164Q100 173 56 164L54 78Q70 62 70 28Z" />
    <path {...s} d="M56 118V164Q68 167 82 168C70 148 62 130 58 104ZM114 84C118 112 120 142 118 169Q134 167 144 164L146 78Q138 72 134 62Z" /><path {...l} d="M72 68C66 82 65 98 67 114L77 114C74 98 76 84 80 70Z" />
    <path {...line} d="M79 31Q81 72 100 74Q119 72 121 31M58 157Q100 166 142 157" />
  </>,
  slacks: ({ b, s, l, e, line, dot }) => <>
    <path {...b} d="M66 18H134C139 44 150 118 160 183Q135 190 109 186L101 82H99L91 186Q65 190 40 183C50 118 61 44 66 18Z" />
    <path {...s} d="M99 82L91 186Q80 188 70 188C80 150 87 112 88 72ZM136 40C142 92 150 140 152 185L160 183C152 122 144 72 139 40ZM101 82L109 186L120 187C113 150 108 112 108 78Z" /><path {...l} d="M68 42C61 88 54 134 48 178L58 179C64 134 70 90 76 42Z" />
    <path {...e} d="M66 16H134L136 30H64Z" /><path {...line} d="M100 30V66Q100 72 94 74M74 34L67 56M126 34L133 56M82 32V44M118 32V44M80 50C76 96 70 142 66 184M120 50C124 96 130 142 134 184" /><path {...l} d="M81 50C77 96 71 142 67 184L71 185C75 142 80 96 84 50ZM121 50C125 96 131 142 135 184L139 184C134 142 128 96 124 50Z" /><g {...dot}><circle cx="104" cy="23" r="2.8" /></g>
  </>,
  jeans: ({ b, s, l, e, line, dot }) => <>
    <path {...b} d="M62 22H138C144 70 148 126 148 183Q134 187 116 185L102 84H98L84 185Q66 187 52 183C52 126 56 70 62 22Z" /><path {...s} d="M98 84L84 185Q76 187 70 186C78 150 84 110 84 70ZM138 60C142 104 143 146 142 185L148 183C148 126 146 90 142 52Z" /><path {...l} d="M66 60C61 98 59 134 59 166L69 166C71 130 73 96 77 60Z" />
    <path {...e} d="M61 20H139L140 34H60ZM52 172Q68 178 86 174L84 185Q66 187 52 183ZM148 172Q132 178 114 174L116 185Q134 187 148 183Z" /><path {...line} d="M72 23V34M88 23V34M112 23V34M128 23V34" />
    <path {...line} strokeDasharray="4 3.5" d="M66 40Q68 56 84 55Q89 48 89 38M134 40Q132 56 116 55Q111 48 111 38M100 36V80M108 38Q110 66 101 72M63 74C60 106 59 140 58 166M137 74C140 106 141 140 142 166" /><g {...dot}><circle cx="100" cy="27" r="3.2" /></g>
  </>,
  leggings: ({ b, s, l, e, line }) => <>
    <path {...b} d="M66 18H134C142 60 142 104 132 140L126 186Q116 190 107 186L102 88H98L93 186Q84 190 74 186L68 140C58 104 58 60 66 18Z" /><path {...s} d="M98 88L93 186Q88 188 84 188C88 150 88 116 86 76ZM134 40C138 82 134 118 126 146L120 188L126 186L132 140C140 106 141 66 136 32Z" /><path {...l} d="M68 48C64 80 67 112 74 140L81 140C75 112 74 80 78 48Z" />
    <path {...e} d="M66 16H134L138 42Q100 50 62 42Z" /><path {...line} d="M62 43Q100 51 138 43M100 48V84M75 179Q84 183 93 179M107 179Q116 183 125 179" />
  </>,
  blazer: ({ b, b2, s, l, e, line, dot }) => <>
    {two(<><path {...b2} d="M58 46C42 52 35 82 28 126L23 160Q35 168 48 163L62 104Z" /><path {...s} d="M52 80C50 108 44 138 42 165L48 163L62 104Z" /></>)}
    <path {...e} d="M78 34Q100 44 122 34L118 80L106 172L96 172L82 80Z" />
    <path {...b} d="M78 32C62 37 54 41 51 50L56 104L46 172Q74 186 108 174L98 108ZM122 32C138 37 146 41 149 50L144 104L154 172Q132 184 112 176L98 108Z" />
    <path {...s} d="M56 104L46 172Q60 179 76 180C68 152 62 130 60 100ZM118 104C124 130 128 152 128 180Q142 179 154 172L144 100Z" /><path {...l} d="M62 48C59 68 61 88 63 100L72 100C69 82 68 66 72 48Z" />
    <path {...b2} d="M78 30L64 52L74 60L66 66L98 110L86 62ZM122 30L136 52L126 60L134 66L98 110L114 62Z" /><path {...line} d="M78 30L64 52L74 60L66 66L98 110L108 172M122 30L136 52L126 60L134 66L98 110M58 138L84 141M118 141L144 138" /><g {...dot}><circle cx="103" cy="116" r="3.4" /></g>
  </>,
  shorts: ({ b, s, l, e, line, dot }) => <>
    <path {...b} d="M58 50H142L160 142Q134 152 108 146L101 98H99L92 146Q66 152 40 142Z" /><path {...s} d="M99 98L92 146Q84 148 76 148C84 124 88 106 88 84ZM140 80L152 145L160 142L146 72Z" /><path {...l} d="M62 68L50 132L60 134L72 68Z" /><path {...e} d="M57 48H143L145 62H55Z" /><path {...line} d="M100 62V92M60 68Q68 80 54 86M140 68Q132 80 146 86" /><g {...dot}><circle cx="100" cy="55" r="3" /></g>
  </>,
  skirt: ({ b, s, l, e }) => <><path {...b} d="M66 44H134C142 86 158 124 168 158Q100 184 32 158C42 124 58 86 66 44Z" /><path {...s} d="M80 58C74 100 66 136 62 167Q72 170 82 171C86 134 88 96 90 58ZM118 58C122 100 128 136 134 168Q148 166 158 162C142 130 132 94 128 58Z" /><path {...l} d="M70 60C62 98 52 130 44 156L52 160C62 130 72 98 76 60Z" /><path {...e} d="M65 42H135L137 57H63Z" /></>,
  dress: ({ b, s, l, e, line }) => <><path {...line} strokeWidth="5" d="M76 22V44M124 22V44" /><path {...b} d="M70 42Q84 56 100 46Q116 56 130 42C132 62 130 78 126 92C142 122 156 150 164 178Q100 198 36 178C44 150 58 122 74 92C70 78 68 62 70 42Z" /><path {...s} d="M84 98C78 130 68 158 62 185Q74 188 84 189C90 156 92 126 94 98ZM114 98C120 130 130 158 138 186Q150 184 164 178C150 146 136 118 126 96Z" /><path {...l} d="M76 60C76 74 78 82 80 90C66 118 56 146 50 172L58 174C68 146 78 118 88 92Z" /><path {...e} d="M74 88Q100 97 126 88L128 98Q100 107 72 98Z" /></>,
  boots: ({ b, b2, s, l, e, line, knit, white }) => <>
    {[[-6, -4, b2], [0, 0, b]].map(([x, y, f], i) => <g key={i} transform={i ? undefined : 'translate(46 -14)'}><path {...f} d="M44 40H94L96 112C122 118 138 128 140 150V160H42Z" /><path {...s} d="M80 44L82 118C104 124 118 134 122 160H140V150C138 128 122 118 96 112L94 44Z" /><path {...l} d="M52 52V146H60V52Z" /><path {...line} d="M66 70L92 74M66 74L92 70M66 88L93 92M66 92L93 88M67 106L96 110M67 110L95 106" /><path {...e} d="M40 158H142Q144 170 138 174H42Q38 168 40 158Z" /><path {...white} d="M38 26Q68 18 98 26Q104 38 98 50Q68 58 40 50Q34 38 38 26Z" /></g>)}
  </>,
  rainboots: ({ b, b2, s, l, e }) => <>{[b2, b].map((f, i) => <g key={i} transform={i ? undefined : 'translate(44 -12)'}><path {...f} d="M48 28Q70 34 94 28L96 116C122 120 138 132 140 160H46Z" /><path {...s} d="M80 34L82 122C104 126 118 138 122 160H140C138 132 122 120 96 116L94 32Z" /><path {...l} d="M56 46V140Q60 148 64 140V46Z" /><path {...e} d="M47 26Q70 33 95 26L96 42Q70 48 47 42ZM42 158H143Q144 172 138 174H44Z" /></g>)}</>,
  shoes: ({ b, b2, s, l, e, line }) => <>{[b2, b].map((f, i) => <g key={i} transform={i ? 'translate(0 8)' : 'translate(34 -34)'}><path {...f} d="M26 92C40 98 56 94 68 84C84 100 104 112 134 116C152 118 158 130 156 142H26Z" /><path {...s} d="M104 142C108 126 116 118 134 116C152 118 158 130 156 142Z" /><path {...l} d="M34 104Q50 108 62 100L58 96Q46 102 34 98Z" /><path {...line} d="M74 104L90 96M84 112L100 104M96 118L111 110" /><path {...e} d="M24 140H157Q160 152 152 156H28Q22 152 24 140Z" /></g>)}</>,
  sandals: ({ b, s, e, line }) => two(<g transform="rotate(-5 60 100)"><path {...b} d="M58 30C82 30 88 64 84 100C84 140 82 172 60 174C38 172 36 140 36 104C32 62 38 30 58 30Z" /><path {...s} d="M70 40C78 70 76 140 62 172C82 170 84 140 84 100C88 64 82 42 70 36Z" /><path {...e} d="M34 100Q46 62 60 54Q76 62 86 98L78 104Q70 78 60 68Q50 78 42 106Z" /><path {...line} d="M60 40V58" /></g>),
  hat: ({ b, s, l, e, knit, white }) => <><path {...b} d="M40 134Q34 48 100 44Q166 48 160 134Z" /><path {...knit} d="M40 134Q34 48 100 44Q166 48 160 134Z" /><path {...s} d="M124 50C140 74 142 108 140 134H160Q166 62 124 50Z" /><path {...l} d="M62 66C52 88 52 112 54 130L66 130C64 106 66 84 76 62Z" /><path {...e} d="M32 122Q100 134 168 122Q174 142 168 162Q100 174 32 162Q26 142 32 122Z" /><path {...knit} d="M32 122Q100 134 168 122Q174 142 168 162Q100 174 32 162Q26 142 32 122Z" /><g {...white}><circle cx="100" cy="32" r="20" /><circle cx="86" cy="26" r="10" /><circle cx="114" cy="26" r="10" /><circle cx="90" cy="42" r="10" /><circle cx="111" cy="42" r="10" /><circle cx="100" cy="17" r="9" /></g></>,
  gloves: ({ b, s, l, e, knit }) => two(<g transform="rotate(-12 60 110)"><path {...b} d="M36 138L30 84C26 50 38 34 56 34C74 34 82 50 80 82L79 96C86 82 98 84 97 98C94 116 84 126 78 138Z" /><path {...knit} d="M36 138L30 84C26 50 38 34 56 34C74 34 82 50 80 82L79 96C86 82 98 84 97 98C94 116 84 126 78 138Z" /><path {...s} d="M66 40C74 66 70 110 64 138H78C84 126 94 116 97 98C98 84 86 82 79 96L80 82C82 56 76 42 66 38Z" /><path {...l} d="M40 58C38 78 40 104 43 126L51 126C48 100 48 78 50 54Z" /><path {...e} d="M31 134Q57 142 83 134L84 164Q57 172 32 164Z" /></g>),
  scarf: ({ b, b2, s, l, e, knit, line }) => <><path {...b2} d="M104 70L134 66L148 164L112 170Z" /><path {...knit} d="M104 70L134 66L148 164L112 170Z" /><path {...line} d="M114 170l1 14M122 169l1 14M130 168l1 14M138 167l2 14M146 165l2 14" /><path {...b} d="M80 72L112 78L100 180L62 174Z" /><path {...knit} d="M80 72L112 78L100 180L62 174Z" /><path {...s} d="M96 76L112 78L100 180L84 178Z" /><path {...e} d="M66 150L103 156L102 164L65 158Z" /><path {...line} d="M65 175l-2 14M73 176l-2 14M82 177l-2 14M90 179l-2 14M98 180l-2 14" /><path {...b2} d="M44 46Q100 12 156 46Q168 66 152 82Q100 104 48 82Q32 66 44 46Z" /><path {...knit} d="M44 46Q100 12 156 46Q168 66 152 82Q100 104 48 82Q32 66 44 46Z" /><path {...e} d="M62 46Q100 26 138 46Q100 66 62 46Z" /><path {...s} d="M48 82Q100 104 152 82Q166 68 157 48Q150 74 100 80Q62 80 42 62Q42 74 48 82Z" /><path {...l} d="M50 58Q70 72 98 73L98 66Q72 64 54 50Z" /></>,
  umbrella: ({ b, b2, s, l, e, line }) => <><path {...line} strokeWidth="6" d="M100 26V162Q100 184 120 184Q138 184 137 166" /><path {...b} d="M12 104C16 52 54 26 100 24C146 26 184 52 188 104Q172 88 156 104Q142 88 128 104Q114 88 100 104Q86 88 72 104Q58 88 44 104Q28 88 12 104Z" /><path {...b2} d="M100 24C82 44 72 74 72 104Q86 88 100 104Q114 88 128 104C128 74 118 44 100 24Z" /><path {...s} d="M100 24C146 26 184 52 188 104Q172 88 156 104C154 68 134 40 100 24Z" /><path {...l} d="M26 88C34 58 58 42 82 36C60 50 48 68 44 90Q34 88 26 88Z" /></>,
  sunglasses: ({ b, l, e }) => <><path {...e} d="M18 78Q100 66 182 78L180 92Q176 130 144 130Q114 130 108 96Q100 90 92 96Q86 130 56 130Q24 130 20 92Z" /><path {...b} d="M30 88Q58 82 84 90Q80 120 56 120Q32 120 30 88ZM170 88Q142 82 116 90Q120 120 144 120Q168 120 170 88Z" /><path {...l} d="M38 92L56 90L44 112Q38 104 38 92ZM124 94L142 90L130 112Q124 104 124 94Z" /></>,
  sunhat: ({ b, b2, s, l, e, knit }) => <><ellipse {...b2} cx="100" cy="124" rx="86" ry="34" /><ellipse {...knit} cx="100" cy="124" rx="86" ry="34" /><path {...s} d="M46 126Q100 156 156 124L152 112H50Z" /><path {...b} d="M54 118Q50 50 100 48Q150 50 146 118Q100 140 54 118Z" /><path {...knit} d="M54 118Q50 50 100 48Q150 50 146 118Q100 140 54 118Z" /><path {...e} d="M53 98Q100 120 147 98L146 119Q100 141 54 119Z" /><path {...l} d="M66 72Q74 58 90 56Q76 70 72 94L64 91Q62 80 66 72Z" /></>,
  sunscreen: ({ b, s, l, e, line }) => <><path {...e} d="M78 22H122V52H78Z" /><path {...b} d="M66 52H134Q144 60 144 76L138 178Q100 186 62 178L56 76Q56 60 66 52Z" /><path {...s} d="M116 54C124 90 122 146 118 182L138 178L144 76Q144 60 134 52Z" /><path {...l} d="M68 66L72 164H80L78 66Z" /><circle cx="100" cy="112" r="15" fill="#f7c566" /><path stroke="#f7c566" strokeWidth="5" strokeLinecap="round" d="M100 86v-7M100 145v-7M74 112h-7M133 112h-7M82 94l-5-5M123 135l-5-5M118 94l5-5M77 135l5-5" /></>,
}
const PRINT = {
  stripes: (c) => [18, <rect key="a" y="0" width="18" height="7" fill={c} />],
  checks: (c) => [22, <g key="a" fill={c}><rect width="22" height="8" opacity=".55" /><rect width="8" height="22" opacity=".55" /></g>],
  dots: (c) => [18, <g key="a" fill={c}><circle cx="5" cy="5" r="3" /><circle cx="14" cy="14" r="3" /></g>],
  floral: (c) => [34, <g key="a" fill={c}>{[[9, 10], [26, 26]].map(([x, y]) => <g key={x}>{[0, 72, 144, 216, 288].map(r => <ellipse key={r} cx={x} cy={y - 4.4} rx="2.6" ry="4" transform={`rotate(${r} ${x} ${y})`} />)}<circle cx={x} cy={y} r="1.9" fill="#f2c25b" /></g>)}</g>],
}
// piece: one of your own (lib/wardrobe.js), in its own cut, colour and pattern.
export function Garment({ id, piece = null, size = 64, className = '' }) {
  const u = 'g' + useId().replace(/:/g, ''), cut = piece?.kind === id ? cutOf(piece) : '', draw = ART[cut] || ART[id]
  if (!draw) return null
  const lite = mix('var(--gt)', 80, '#fff'), dark = mix('var(--gt)', 74, '#2c2f58')
  const p = {
    b: { fill: `url(#${u}b)` }, b2: { fill: `url(#${u}d)` }, e: { fill: mix('var(--gt)', 84, '#2c2f58') },
    s: { fill: `url(#${u}s)` }, l: { fill: `url(#${u}l)` }, knit: { fill: `url(#${u}k)`, opacity: .3 },
    line: { fill: 'none', stroke: mix('var(--gt)', 58, '#2c2f58'), strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: .6 }, dot: { fill: mix('var(--gt)', 48, '#2c2f58') }, white: { fill: mix('var(--gt)', 12, '#fffaf3') },
  }
  // The pattern is laid over the cloth alone: the same shapes again, everything else left out.
  const print = piece && PRINT[piece.pattern]?.(piece.color2 || '#ffffff'), none = { display: 'none' }
  const only = { b: { fill: `url(#${u}p)` }, b2: { fill: `url(#${u}p)` }, e: none, s: none, l: none, knit: none, line: none, dot: none, white: none }
  return <svg className={`gm ${className}`} data-piece={id} data-cut={cut || undefined} viewBox="0 0 200 200" width={size} height={size} aria-hidden="true" style={{ '--gt': piece?.color || TINT[id] }}>
    <defs>
      <linearGradient id={`${u}b`} x1=".1" y1="0" x2=".7" y2="1"><stop offset="0" stopColor={lite} /><stop offset=".55" stopColor="var(--gt)" /><stop offset="1" stopColor={mix('var(--gt)', 86, '#2c2f58')} /></linearGradient>
      <linearGradient id={`${u}d`} x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stopColor={mix('var(--gt)', 92, '#fff')} /><stop offset="1" stopColor={dark} /></linearGradient>
      <linearGradient id={`${u}s`} x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stopColor="#23264f" stopOpacity="0" /><stop offset="1" stopColor="#23264f" stopOpacity=".24" /></linearGradient>
      <linearGradient id={`${u}l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <pattern id={`${u}k`} width="7" height="8" patternUnits="userSpaceOnUse"><path d="M0 1L3.5 5L7 1M0 5L3.5 9L7 5" fill="none" stroke={mix('var(--gt)', 50, '#2c2f58')} strokeWidth="1.1" /></pattern>
      {print && <pattern id={`${u}p`} width={print[0]} height={print[0]} patternUnits="userSpaceOnUse">{print[1]}</pattern>}
    </defs>
    {draw(p)}
    {print && <g opacity=".82">{draw(only)}</g>}
  </svg>
}

// Where each piece goes: across and down in %, how big, how far turned, what's in front.
const MAIN = ['coat', 'raincoat', 'jacket', 'dress', 'sweater', 'longsleeve', 'tee']
const SPOT = {
  main: [42, 47, 78, -9, 4], under: [68, 38, 64, 12, 3], under2: [31, 32, 54, -18, 2], legs: [68, 66, 60, 9, 2], head: [22, 15, 40, -16, 6], neck: [78, 57, 46, 14, 6], hands: [19, 81, 38, -14, 7], feet: [79, 87, 41, 7, 7], hold: [80, 18, 52, 20, 1], face: [24, 38, 36, -12, 8], tube: [87, 60, 28, 14, 6],
}
const PLACE = { trousers: 'legs', shorts: 'legs', skirt: 'legs', boots: 'feet', rainboots: 'feet', shoes: 'feet', sandals: 'feet', hat: 'head', sunhat: 'head', scarf: 'neck', gloves: 'hands', umbrella: 'hold', sunglasses: 'face', sunscreen: 'tube' }
export function layout(pieces) {
  const top = (p) => MAIN.indexOf(p.kind), tops = pieces.filter(p => top(p) >= 0).sort((a, b) => top(a) - top(b)), spots = ['main', 'under', 'under2'], seen = {}
  return pieces.map(p => {
    const at = tops.includes(p) ? spots[tops.indexOf(p)] : PLACE[p.kind]
    if (!at || seen[at]) return null
    seen[at] = 1; const [x, y, w, r, z] = SPOT[at]
    return { p, x, y, w, r, z }
  }).filter(Boolean)
}
// ids: your own pieces and stand-ins, as an outfit holds them. onPick: each one can be tapped.
export function Outfit({ ids, wardrobe = {}, label, onPick = null, on = '' }) {
  const pieces = piecesOf(ids, wardrobe), Piece = onPick ? 'button' : 'span'
  return <div className={`outfit-art${onPick ? ' pick' : ''}`} data-testid="outfit-art" role={onPick ? 'group' : 'img'} aria-label={label || pieces.map(p => p.name).join(', ')}>
    {layout(pieces).map(({ p, ...at }, i) => <Piece key={p.id} {...(onPick ? { type: 'button', 'aria-label': `Change ${p.name}`, className: on === p.id ? 'on' : undefined, onClick: () => onPick(p) } : {})} data-id={p.id} data-kind={p.kind} style={{ left: `${at.x - at.w / 2}%`, top: `${at.y - at.w / 2}%`, width: `${at.w}%`, zIndex: at.z, '--r': `${at.r}deg`, '--n': i }}><Garment id={p.kind} piece={p.color ? p : null} size="100%" /></Piece>)}
  </div>
}
