/**
 * Gemeinsame Bausteine für Unterseiten und Startseite (Einheitlichkeit 08.12.):
 *   · AbschnittsBadge: Überschrift einer Liste als getönte Pille mit feiner
 *     Linie ab dem Badge-Ende (wie „Heute dran“ auf der Kinder-Startseite).
 *   · Hinweis: ruhiger Erklärkasten, Glas, ein Symbol, zwei Töne.
 */

export const ABSCHNITT_FARBE = {
  aktuell: '#0F8A82',
  achtung: '#C98A2B',
  info: '#5B7A99',
  vergangen: '#7C8A89',
} as const

export function AbschnittsBadge({ titel, farbe = ABSCHNITT_FARBE.aktuell, zahl, icon, className = 'mb-3' }: {
  titel: string
  farbe?: string
  zahl?: number
  icon?: string
  className?: string
}) {
  return (
    <div className={`flex items-center ${className}`}>
      <span
        className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full pl-3 ${zahl !== undefined ? 'pr-1' : 'pr-3'} py-1 backdrop-blur-sm`}
        // Weißer Grund unter der Tönung: lesbar auch über dem Winterbild.
        style={{ background: `linear-gradient(${farbe}1c, ${farbe}1c), rgba(255,255,255,.78)`, boxShadow: `inset 0 0 0 1px ${farbe}33` }}
      >
        {icon && <span className="msym text-[15px]" style={{ color: farbe, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{icon}</span>}
        <span className="text-[12.5px] font-extrabold tracking-tight" style={{ color: farbe }}>{titel}</span>
        {zahl !== undefined && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white" style={{ background: farbe }}>{zahl}</span>
        )}
      </span>
      <span aria-hidden className="flex-1 h-px origin-left scale-y-50" style={{ background: `linear-gradient(90deg, ${farbe}4d, ${farbe}0d)` }} />
    </div>
  )
}

export function Hinweis({ children, ton = 'info', icon, className = '' }: {
  children: React.ReactNode
  ton?: 'info' | 'achtung'
  icon?: string
  className?: string
}) {
  const farbe = ton === 'achtung' ? ABSCHNITT_FARBE.achtung : ABSCHNITT_FARBE.info
  return (
    <div
      className={`karte-glas flex items-start gap-2.5 rounded-xl px-3.5 py-3 ring-1 ring-inset ${className}`}
      style={{ background: ton === 'achtung' ? 'rgba(248,236,214,.6)' : 'rgba(255,255,255,.5)', ['--tw-ring-color' as string]: `${farbe}33` }}
    >
      <span className="msym text-[18px] flex-shrink-0 mt-px" style={{ color: farbe, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
        {icon ?? (ton === 'achtung' ? 'warning' : 'info')}
      </span>
      <div className="text-[12.5px] font-medium text-kh-dark/80 leading-relaxed min-w-0">{children}</div>
    </div>
  )
}
