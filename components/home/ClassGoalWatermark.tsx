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
/** Durchschnittsfarbe der obersten Bildzeile von season-christmas-evening-1.webp (eigener Dateiname pro Motiv, sonst liefern Caches alte Fassungen). */
const WINTER_SKY = '#394c6a'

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

  // Handy-Startseite im Winter: Bild als Vollbild-Hintergrund. iOS färbt die
  // Statusleiste aus der body-Farbe (siehe BodyTheme), daher dort die Himmels-
  // farbe der obersten Bildzeile, damit Leiste und Bild eine Fläche ergeben.
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 767px)').matches
    const active = !!winter && pathname === '/' && mobile
    document.documentElement.classList.toggle('winter-home', active)
    if (!active) return
    const prev = document.body.style.backgroundColor
    document.body.style.backgroundColor = WINTER_SKY
    return () => {
      document.body.style.backgroundColor = prev
      document.documentElement.classList.remove('winter-home')
    }
  }, [winter, pathname])
  // Solange unklar: nichts zeigen, damit die Berge nicht kurz aufblitzen.
  if (pathname !== '/' || winter === null) return null

  return (
    <>
    {winter && (
      /* Handy, nur in der Weihnachtszeit: Bild als fester Vollbild-Hintergrund
         hinter den Glas-Karten, ohne Weiß-Übergang. Begrüßung wird dafür weiß
         (globals.css, html.winter-home). Bewusste, zeitlich begrenzte Ausnahme
         von „Startseite ohne Deko-Banner“. */
      <div className="md:hidden fixed inset-0 pointer-events-none select-none z-0">
        <img
          src="/images/season-christmas-evening-1.webp"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover"
          style={{ objectPosition: '72% center' }}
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
