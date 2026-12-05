'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { isWinterSeason } from '@/components/layout/WinterTheme'

/** Dezentes Bergpanorama, das an der abgerundeten oberen rechten Ecke des
 *  App-Fensters anliegt und nach innen (unten/links) ausfadet. Wird auf
 *  Layout-Ebene gerendert, damit es bis an die Fensterkante reicht statt im
 *  Content-Innenabstand zu enden. Nur auf der Startseite, nur Desktop. */
/** Winterbild: höherer Streifen, 80 px über den Fensterrand hinausgezogen,
 *  damit der Schlitten über den Karten fliegt (sonst steckt er hinter der
 *  rechten Spalte), damit Dorf und Christbaum
 *  durch die Glas-Karten sichtbar sind. Ausblenden erst ganz unten, sonst bleibt
 *  die Häuserreihe als blasse waagrechte „Kante“ im Verlauf stehen. */
const WINTER_MASK = 'linear-gradient(to left, black 60%, transparent 99%), linear-gradient(to bottom, black 55%, transparent 100%)'

export default function ClassGoalWatermark() {
  const pathname = usePathname()
  // In der Weihnachtszeit (gleiche Regel wie der Schnee) das Winterdorf statt
  // der Berge. Erst nach dem Mounten prüfen, sonst Hydration-Mismatch.
  // Weitere Varianten (Tag-Dorf) für ein späteres Jahr: /images/season-christmas-day.webp
  // /images/season-christmas-alt.webp und /images/season-christmas-evening-2.webp
  // (Achtung: dort fliegen die Rentiere nach links, also aus dem Bild heraus).
  const [winter, setWinter] = useState<boolean | null>(null)
  useEffect(() => { setWinter(isWinterSeason()) }, [])
  // Solange unklar: nichts zeigen, damit die Berge nicht kurz aufblitzen.
  if (pathname !== '/' || winter === null) return null

  return (
    <>
    {winter && (
      /* Handy, nur in der Weihnachtszeit: Bild hinter der Begrüßung, läuft
         nach unten in Weiß aus, die Agenda-Karte schiebt sich darüber.
         Weißer Schleier darüber hält die dunkle Begrüßungsschrift lesbar.
         Bewusste, zeitlich begrenzte Ausnahme von „Startseite ohne Deko-Banner“. */
      <div className="md:hidden absolute top-0 inset-x-0 h-[230px] pointer-events-none select-none z-0 overflow-hidden">
        <img
          src="/images/season-christmas-evening-1.webp"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover"
          style={{
            objectPosition: '30% 18%',
            opacity: 0.85,
            maskImage: 'linear-gradient(to bottom, black 45%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black 45%, transparent 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          // Oben reines Weiß: iOS zeigt die Statusleiste als feste weiße Fläche,
          // ohne diesen Übergang stößt das Bild dort mit harter Kante an.
          style={{ background: 'linear-gradient(to bottom, #fff 0px, rgba(255,255,255,.65) 48px, rgba(255,255,255,.4) 60%, rgba(255,255,255,0))' }}
        />
      </div>
    )}
    <div className={`hidden md:block absolute right-0 pointer-events-none select-none z-0 overflow-hidden ${winter ? '-top-[80px] h-[640px] w-[60%] max-w-[880px]' : 'top-0 h-[360px] w-[46%] max-w-[660px]'}`}>
      <img
        src={winter ? '/images/season-christmas-evening-1.webp' : '/images/season-mountain.webp'}
        alt=""
        aria-hidden="true"
        className="w-full h-full object-cover"
        style={{
          // Winterbild: breiterer Streifen (mehr linke Bildseite) und leicht nach oben
          // geschoben, damit Schlitten und Gipfel über den Karten liegen.
          objectPosition: winter ? '35% 30%' : '58% calc(100% - 20px)',
          opacity: 0.74,
          filter: 'saturate(1.1)',
          maskImage: winter ? WINTER_MASK : 'linear-gradient(to left, black 60%, transparent 99%), linear-gradient(to bottom, black 20%, transparent 90%)',
          WebkitMaskImage: winter ? WINTER_MASK : 'linear-gradient(to left, black 60%, transparent 99%), linear-gradient(to bottom, black 20%, transparent 90%)',
          maskComposite: 'intersect',
          WebkitMaskComposite: 'source-in',
        }}
      />
    </div>
    </>
  )
}
