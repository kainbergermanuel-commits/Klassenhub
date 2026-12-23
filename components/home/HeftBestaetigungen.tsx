import Link from 'next/link'
import type { OffeneBestaetigung } from '@/lib/heftBestaetigungen'

const KACHEL = 'flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 py-2.5 ring-1 ring-inset ring-[#7C8A89]/20 tap'
const MAX = 3

/**
 * Nachrichten, die noch „Zur Kenntnis genommen“ brauchen. Jede Zeile springt
 * im Heft direkt zu ihrer Nachricht. Bestätigt wird bewusst erst dort: wer
 * hier abhakt, hätte nur den Anfang gelesen.
 */
export function HeftBestaetigungZeilen({ items }: { items: OffeneBestaetigung[] }) {
  if (items.length === 0) return null
  const weitere = items.length - MAX
  return (
    <>
      {items.slice(0, MAX).map(b => {
        const inhalt = (
          <>
            <span className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0 bg-kh-teal-light">
              <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>menu_book</span>
            </span>
            <span className="flex-1 min-w-0">
              <span className="block font-semibold text-[14px] leading-snug text-kh-dark line-clamp-2">{b.text}</span>
              <span className="block text-[13px] font-semibold text-kh-muted mt-0.5 truncate">
                Bitte bestätigen · {b.childName ? `${b.childName} · ` : ''}
                {new Date(b.createdAt).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', timeZone: 'Europe/Vienna' })}
              </span>
            </span>
            <span className="msym text-[20px] text-kh-teal flex-shrink-0">chevron_right</span>
          </>
        )
        // Beim Geschwisterkind ein echtes <a>: <Link> lädt vor, und schon das
        // Vorladen würde hier das aktive Kind umschalten.
        return b.wechselt
          ? <a key={b.id} href={b.href} className={KACHEL}>{inhalt}</a>
          : <Link key={b.id} href={b.href} className={KACHEL}>{inhalt}</Link>
      })}
      {weitere > 0 && (
        <p className="text-[13px] font-medium text-kh-muted px-1">
          {weitere === 1 ? 'Eine weitere Nachricht wartet' : `${weitere} weitere Nachrichten warten`} auf Ihre Bestätigung.
        </p>
      )}
    </>
  )
}

/** Eigene Karte für die bisherige Eltern-Startseite. */
export default function HeftBestaetigungKarte({ items }: { items: OffeneBestaetigung[] }) {
  if (items.length === 0) return null
  return (
    <section className="home-glass rounded-2xl p-5 mb-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark mb-3">
        <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>task_alt</span>
        {items.length === 1 ? '1 Bestätigung offen' : `${items.length} Bestätigungen offen`}
      </h2>
      <div className="flex flex-col gap-2">
        <HeftBestaetigungZeilen items={items} />
      </div>
    </section>
  )
}
