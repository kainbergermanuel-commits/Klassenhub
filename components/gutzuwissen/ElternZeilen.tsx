import Link from 'next/link'
import type { ElternHinweis } from '@/lib/gutZuWissen'

const KACHEL = 'flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 py-2.5 ring-1 ring-inset ring-[#7C8A89]/20 tap'

/** „Zu tun“ auf der Eltern-Startseite. Nennt nie den Inhalt einer Angabe. */
export default function ElternZeilen({ items }: { items: ElternHinweis[] }) {
  return (
    <>
      {items.map(h => {
        const inhalt = (
          <>
            <span className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0 bg-kh-teal-light">
              <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{h.icon}</span>
            </span>
            <span className="flex-1 min-w-0">
              <span className="block font-semibold text-[14px] leading-snug text-kh-dark">{h.titel}</span>
              <span className="block text-[13px] font-semibold text-kh-leise mt-0.5 truncate">{h.text}</span>
            </span>
            <span className="msym text-[20px] text-kh-teal flex-shrink-0" aria-hidden="true">chevron_right</span>
          </>
        )
        // Beim Geschwisterkind ein echtes <a>: <Link> lädt vor und würde
        // damit schon das aktive Kind umschalten.
        return h.wechselt
          ? <a key={h.key} href={h.href} className={KACHEL}>{inhalt}</a>
          : <Link key={h.key} href={h.href} className={KACHEL}>{inhalt}</Link>
      })}
    </>
  )
}
