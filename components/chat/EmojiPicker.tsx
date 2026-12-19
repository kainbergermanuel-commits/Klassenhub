'use client'

/**
 * Emoji-Auswahl für den Klassenchat. Bewusst eine feste, kindgerechte
 * Auswahl statt aller 3600 Emojis: schnell zu finden, nichts Unpassendes.
 * „Zuletzt“ merkt sich das Gerät (localStorage), nicht die Datenbank.
 */

import { useEffect, useState } from 'react'

const GRUPPEN: { titel: string; zeichen: string; emojis: string[] }[] = [
  { titel: 'Gesichter', zeichen: '😀', emojis: ['😀','😃','😄','😁','😆','😅','😂','🤣','🙂','😉','😊','😇','🥰','😍','🤩','😘','😋','😛','😜','🤪','😎','🤓','🥳','😏','🤔','🤭','🤫','😶','😐','🙄','😬','😮','😯','😲','😳','🥺','😢','😭','😤','😡','🤯','😱','😴','🤒','🤧','😷','🥶','🥵','🤠','🤡','👻','🤖','👽','💩'] },
  { titel: 'Gesten & Herzen', zeichen: '👍', emojis: ['👍','👎','👏','🙌','👋','🤝','🙏','✌️','🤞','🤟','👌','🤙','💪','👀','🫶','❤️','🧡','💛','💚','💙','💜','🖤','🤍','💖','💯','✨','⭐','🌟','🔥','💥','💤','💬','❓','❗','✅','❌'] },
  { titel: 'Tiere & Natur', zeichen: '🐶', emojis: ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🐦','🦄','🐝','🦋','🐢','🐍','🦖','🐙','🐬','🐳','🦈','🌸','🌻','🌳','🍀','🌈','☀️','🌙','⛄','❄️','🌊'] },
  { titel: 'Essen', zeichen: '🍕', emojis: ['🍎','🍌','🍓','🍉','🍇','🍒','🥕','🌽','🥨','🍞','🧀','🍕','🍔','🍟','🌭','🌮','🍝','🍦','🍩','🍪','🎂','🍰','🍫','🍬','🍭','🧃','🥤','☕'] },
  { titel: 'Schule & Freizeit', zeichen: '⚽', emojis: ['📚','📖','✏️','📝','📐','🎒','🏫','💻','🧮','🔬','🎨','🎵','🎸','🎹','🎮','🧩','⚽','🏀','🏐','🎾','🏓','⛷️','🚴','🏊','🏆','🥇','🎉','🎁','🎄','🎃','🚌','🚂','✈️','🚀'] },
]
const SPEICHER = 'chat-emojis-zuletzt'

export default function EmojiPicker({ onWahl }: { onWahl: (e: string) => void }) {
  const [zuletzt, setZuletzt] = useState<string[]>([])
  // Reiter über den Titel merken, nicht über die Position: sobald „Zuletzt“
  // vorne dazukommt, verrutschen sonst alle Positionen.
  const [gruppe, setGruppe] = useState('Gesichter')

  useEffect(() => {
    try { setZuletzt(JSON.parse(localStorage.getItem(SPEICHER) ?? '[]')) } catch { /* egal */ }
  }, [])

  const waehle = (e: string) => {
    onWahl(e)
    const neu = [e, ...zuletzt.filter(x => x !== e)].slice(0, 16)
    setZuletzt(neu)
    try { localStorage.setItem(SPEICHER, JSON.stringify(neu)) } catch { /* egal */ }
  }

  const reiter = [...(zuletzt.length ? [{ titel: 'Zuletzt', zeichen: '🕘', emojis: zuletzt }] : []), ...GRUPPEN]
  const aktiv = reiter.find(r => r.titel === gruppe) ?? GRUPPEN[0]

  return (
    <div className="modal-panel mb-2 rounded-[24px] bg-white/80 backdrop-blur-xl border border-white/90 shadow-[0_8px_24px_rgba(21,54,63,.14)] overflow-hidden">
      <div className="flex gap-1 px-2 pt-2 overflow-x-auto">
        {reiter.map(r => (
          <button key={r.titel} onClick={() => setGruppe(r.titel)} aria-label={r.titel} title={r.titel}
            className={`w-10 h-10 flex-shrink-0 rounded-full text-[22px] flex items-center justify-center ${aktiv === r ? 'bg-kh-teal/15' : ''}`}>
            {r.zeichen}
          </button>
        ))}
      </div>
      <div className="px-3 pt-1 text-[12px] font-bold text-kh-muted uppercase tracking-wide">{aktiv.titel}</div>
      <div className="grid grid-cols-8 md:grid-cols-12 gap-0.5 p-2 max-h-[208px] overflow-y-auto">
        {aktiv.emojis.map(e => (
          <button key={e} onClick={() => waehle(e)} aria-label={e}
            className="h-11 rounded-xl text-[26px] leading-none flex items-center justify-center">
            {e}
          </button>
        ))}
      </div>
    </div>
  )
}
