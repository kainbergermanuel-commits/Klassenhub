/** „Kommt bald“: Vorschau des Klassenchats für Klassen, die ihn noch nicht
 *  nutzen können (lib/vorschau.ts, CHAT_BALD_KLASSEN). Zeigt, worauf man
 *  sich freuen kann, und dass die Regeln zuerst gemeinsam entstehen. */
export default function ChatBald({ istLehrperson }: { istLehrperson: boolean }) {
  const vorfreude = [
    { emoji: '⚡', titel: 'Sofort da', text: 'Nachrichten kommen ohne Warten an, wie in einem echten Chat.' },
    { emoji: '😂', titel: 'Reaktionen', text: 'Lange auf eine Nachricht drücken und ein Emoji dalassen.' },
    { emoji: '↩️', titel: 'Wischen zum Antworten', text: 'Nach rechts wischen, und schon antwortest du genau darauf.' },
    { emoji: '📚', titel: 'HÜ-Hilfe', text: 'Frag die Klasse, wie eine Hausübung geht. Wer gut erklärt, bekommt ein Danke.' },
    { emoji: '🌙', titel: 'Der Chat schläft', text: 'Abends und am Wochenende ruht der Chat. Um 7 Uhr geht es weiter.' },
  ]

  return (
    <div className="max-w-[560px] mx-auto">
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0F8A82] to-[#15363F] text-white px-6 pt-8 pb-7 shadow-[0_12px_40px_rgba(15,138,130,.25)]">
        <div aria-hidden className="absolute -right-6 -top-6 text-[120px] leading-none opacity-15 select-none">💬</div>
        <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[13px] font-semibold tracking-wide">Kommt bald</span>
        <h1 className="font-display text-[30px] leading-tight font-bold mt-3">Euer Klassenchat</h1>
        <p className="text-[16px] text-white/85 mt-2 leading-relaxed">
          {istLehrperson
            ? 'Der Chat ist für diese Klasse vorbereitet, aber noch nicht eingeschaltet. Vor dem Start erarbeitet die Klasse gemeinsam die Chatregeln.'
            : 'Bald könnt ihr hier miteinander schreiben. Vorher überlegen wir gemeinsam in der Klasse, welche Regeln im Chat gelten.'}
        </p>
      </div>

      <h2 className="font-display text-[18px] font-bold text-kh-dark mt-7 mb-3 px-1">Darauf kannst du dich freuen</h2>
      <ul className="space-y-2.5">
        {vorfreude.map(v => (
          <li key={v.titel} className="flex gap-3.5 items-start rounded-2xl bg-white border border-kh-border px-4 py-3.5">
            <span aria-hidden className="text-[26px] leading-none mt-0.5">{v.emoji}</span>
            <div>
              <div className="font-semibold text-[16px] text-kh-dark">{v.titel}</div>
              <div className="text-[15px] text-kh-muted leading-snug mt-0.5">{v.text}</div>
            </div>
          </li>
        ))}
      </ul>

      <p className="text-[14px] text-kh-muted text-center mt-6 mb-2 px-4">
        Im Chat schreiben nur die Kinder der Klasse und die Lehrpersonen. Die Lehrperson kann mitlesen.
      </p>
    </div>
  )
}
