'use client'

import { usePathname } from 'next/navigation'

/**
 * Ladeansicht für alle Seiten in der App: erscheint sofort beim Tippen im
 * Menü, während der Server die Seite baut.
 *
 * Liegt bewusst UNTER dem App-Layout: Rahmen, Menü und Anmeldeprüfung bleiben
 * davon unberührt. Ein Gerüst an der Wurzel (app/loading.tsx) hat am
 * 09.09.2026 die Anmeldung zerlegt, dort also keines anlegen.
 *
 * Drei Formen reichen: Startseite (zwei Spalten), Klassenchat (Vollbild) und
 * alles andere. Steht sofort zart da, damit nie eine leere Fläche aufblitzt,
 * und pulsiert erst, wenn das Laden wirklich dauert (.lade-geruest).
 */
export default function Loading() {
  const pfad = usePathname()
  return (
    <div className={pfad === '/chat' ? undefined : 'lade-geruest'} role="status" aria-label="Seite wird geladen">
      {pfad === '/chat' ? <ChatGeruest /> : pfad === '/' ? <StartGeruest /> : <SeitenGeruest />}
    </div>
  )
}

/** Eine Karte mit Symbolfläche und zwei Zeilen. */
function Karte({ hoehe }: { hoehe: number }) {
  return (
    <div className="kh-card p-5 flex gap-4" style={{ height: hoehe }}>
      <div className="lade-balken w-11 h-11 rounded-2xl flex-shrink-0" />
      <div className="flex-1 min-w-0 pt-1">
        <div className="lade-balken h-4 w-2/5 rounded-lg mb-3" />
        <div className="lade-balken lade-zart h-3 w-4/5 rounded-lg" />
      </div>
    </div>
  )
}

function SeitenGeruest() {
  return (
    <>
      <div className="flex items-center gap-3.5 mb-6">
        <div className="lade-balken w-11 h-11 max-md:w-10 max-md:h-10 rounded-2xl flex-shrink-0" />
        <div className="min-w-0">
          <div className="lade-balken h-6 w-40 rounded-xl mb-2" />
          <div className="lade-balken lade-zart h-3.5 w-28 rounded-lg" />
        </div>
      </div>
      <div className="flex flex-col gap-4">
        {[132, 96, 96].map((h, i) => <Karte key={i} hoehe={h} />)}
      </div>
    </>
  )
}

function StartGeruest() {
  return (
    <>
      <div className="lade-balken h-7 w-56 max-w-[70%] rounded-xl mb-2.5" />
      <div className="lade-balken lade-zart h-4 w-44 rounded-lg mb-6" />
      <div className="grid lg:grid-cols-[1fr_340px] gap-5 lg:gap-6 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          {[260, 200].map((h, i) => <Karte key={i} hoehe={h} />)}
        </div>
        <div className="hidden lg:flex flex-col gap-5">
          {[130, 96, 220].map((h, i) => <Karte key={i} hoehe={h} />)}
        </div>
      </div>
    </>
  )
}

/** Gleiche Fläche wie ChatRoom: am Handy Vollbild über der Menüleiste. Die
 *  Fläche deckt sofort, nur ihr Inhalt blendet ein: Sonst schiene das Menü durch. */
function ChatGeruest() {
  return (
    <div className="chat-nebel isolate flex flex-col max-md:fixed max-md:inset-0 max-md:z-[70] md:relative md:h-[calc(100dvh-112px)] md:rounded-[24px] md:overflow-hidden md:shadow-[0_10px_40px_rgba(21,54,63,.12)]">
      <div className="relative z-10 flex items-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+8px)] md:pt-2.5 pb-2.5 bg-white/55 border-b border-white/70">
        <div className="lade-geruest lade-balken w-10 h-10 rounded-full flex-shrink-0 max-md:ml-9" />
        <div className="lade-geruest">
          <div className="lade-balken h-4 w-28 rounded-lg mb-1.5" />
          <div className="lade-balken lade-zart h-3 w-20 rounded-lg" />
        </div>
      </div>
      <div className="lade-geruest relative z-10 flex-1 min-h-0 overflow-hidden flex flex-col justify-end gap-3 px-3 md:px-5 pb-4">
        {[['58%', 62, false], ['44%', 44, false], ['62%', 62, true], ['50%', 44, false]].map(([b, h, eigen], i) => (
          <div key={i} style={{ width: b as string, height: h as number }}
            className={`rounded-[18px] max-w-[420px] ${eigen ? 'bg-kh-teal/30 self-end mr-1' : 'bg-white/75 ml-9'}`} />
        ))}
      </div>
      <div className="relative z-10 px-3 md:px-5 pb-[calc(env(safe-area-inset-bottom)+12px)]">
        <div className="h-[56px] rounded-full bg-white/75" />
      </div>
    </div>
  )
}
