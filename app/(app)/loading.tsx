/**
 * Ladeansicht für alle Seiten in der App: erscheint sofort beim Tippen im
 * Menü, während der Server die Seite baut.
 *
 * Liegt bewusst UNTER dem App-Layout: Rahmen, Menü und Anmeldeprüfung bleiben
 * davon unberührt. Ein Gerüst an der Wurzel (app/loading.tsx) hat am
 * 09.09.2026 die Anmeldung zerlegt, dort also keines anlegen.
 *
 * Blendet leicht verzögert ein, damit schnelle Seiten nicht flackern.
 */
export default function Loading() {
  return (
    <div className="lade-geruest" role="status" aria-label="Seite wird geladen">
      <div className="h-7 w-44 rounded-xl bg-kh-border/70 mb-2.5" />
      <div className="h-4 w-64 max-w-full rounded-lg bg-kh-border/45 mb-7" />
      <div className="flex flex-col gap-4">
        {[132, 96, 96].map((h, i) => (
          <div key={i} className="kh-card p-5 flex gap-4" style={{ height: h }}>
            <div className="w-11 h-11 rounded-2xl bg-kh-border/60 flex-shrink-0" />
            <div className="flex-1 min-w-0 pt-1">
              <div className="h-4 w-2/5 rounded-lg bg-kh-border/60 mb-3" />
              <div className="h-3 w-4/5 rounded-lg bg-kh-border/40" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
