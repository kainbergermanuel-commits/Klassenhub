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
const WINTER_MASK = 'linear-gradient(to left, black 60%, transparent 99%), linear-gradient(to bottom, black 75%, transparent 100%)'

/** Unterseiten: läuft früher aus, damit Listen auf ruhigem Grund stehen. */
const WINTER_MASK_UNTERSEITE = 'linear-gradient(to left, black 50%, transparent 99%), linear-gradient(to bottom, black 45%, transparent 100%)'

/** Handy: helles Himmelsblau für die iOS-Statusleiste (iOS färbt sie aus der
 *  body-Farbe, siehe BodyTheme). Der Schleier über dem Bild beginnt in genau
 *  diesem Ton, so wirken Leiste und Bild wie eine Fläche. Hell genug, dass
 *  Uhrzeit und Akku (schwarz) lesbar bleiben. */
const MOBILE_SKY = '#c4cad6'

export default function ClassGoalWatermark() {
  const pathname = usePathname()
  // In der Weihnachtszeit (gleiche Regel wie das Winter-Theme) das Winterdorf statt
  // der Berge. Erst nach dem Mounten prüfen, sonst Hydration-Mismatch.
  // Weitere Varianten (Tag-Dorf) für ein späteres Jahr: /images/season-christmas-day.webp
  // /images/season-christmas-alt.webp und /images/season-christmas-evening-2.webp
  // (Achtung: dort fliegen die Rentiere nach links, also aus dem Bild heraus).
  const [winter, setWinter] = useState<boolean | null>(null)
  useEffect(() => { setWinter(isWinterSeason()) }, [])
  useEffect(() => {
    // Alle Seiten, alle Rollen (nicht nur Startseite).
    const active = !!winter && window.matchMedia('(max-width: 767px)').matches
    if (!active) return
    const prev = document.body.style.backgroundColor
    document.body.style.backgroundColor = MOBILE_SKY
    document.documentElement.classList.add('winter-home')
    return () => {
      document.body.style.backgroundColor = prev
      document.documentElement.classList.remove('winter-home')
    }
  }, [winter])
  // Solange unklar: nichts zeigen, damit die Berge nicht kurz aufblitzen.
  if (winter === null) return null
  const home = pathname === '/'

  return (
    <>
    {winter && (
      /* Handy, nur in der Weihnachtszeit, auf ALLEN Seiten: Bild hinter dem Seitenkopf, läuft
         nach unten in Weiß aus, die Agenda-Karte schiebt sich darüber.
         Weißer Schleier darüber hält die dunkle Begrüßungsschrift lesbar.
         Bewusste, zeitlich begrenzte Ausnahme von „Startseite ohne Deko-Banner“. */
      <div className="md:hidden absolute top-0 inset-x-0 h-[560px] pointer-events-none select-none z-0 overflow-hidden">
        <img
          src="/images/season-christmas-evening-1.webp"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover"
          style={{
            // Seit der Streifen 560 px hoch ist, wird das Bild am Handy auf
            // die Höhe skaliert und links/rechts stark beschnitten. Schlitten
            // liegt bei 65–84 % der Bildbreite: 72 % hält ihn ganz im Bild
            // (Kirche und Christbaum bleiben drin, der Gipfel links fällt raus).
            objectPosition: '72% 18%',
            // Bild 30 px nach oben: Schlitten höher, unten läuft es ohnehin aus.
            transform: 'translateY(-30px)',
            opacity: 1,
            maskImage: 'linear-gradient(to bottom, black 78%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black 78%, transparent 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          // Oben exakt der Statusleisten-Ton (MOBILE_SKY), dann durchlässiger:
          // keine Kante unter der Leiste, Begrüßung bleibt lesbar.
          style={{ background: `linear-gradient(to bottom, ${MOBILE_SKY} 0px, rgba(255,255,255,.5) 56px, rgba(255,255,255,.25) 55%, rgba(255,255,255,0))` }}
        />
      </div>
    )}
    {/* Desktop: Startseite immer; im Winter auch auf Unterseiten, dort niedriger
        und blasser (Glas-Karten brauchen etwas dahinter, Listen ruhigen Grund). */}
    {(home || winter) && (
    <div className={`hidden md:block absolute right-0 pointer-events-none select-none z-0 overflow-hidden ${winter ? (home ? '-top-[80px] h-[640px] w-[60%] max-w-[880px]' : 'top-0 h-[420px] w-[55%] max-w-[800px]') : 'top-0 h-[360px] w-[46%] max-w-[660px]'}`}>
      <img
        src={winter ? '/images/season-christmas-evening-1.webp' : '/images/season-mountain.webp'}
        alt=""
        aria-hidden="true"
        className="w-full h-full object-cover"
        style={{
          // Winterbild: breiterer Streifen (mehr linke Bildseite) und leicht nach oben
          // geschoben, damit Schlitten und Gipfel über den Karten liegen.
          objectPosition: winter ? (home ? '35% 30%' : '55% 22%') : '58% calc(100% - 20px)',
          opacity: winter ? (home ? 0.84 : 0.56) : 0.74,
          filter: 'saturate(1.1)',
          maskImage: winter ? (home ? WINTER_MASK : WINTER_MASK_UNTERSEITE) : 'linear-gradient(to left, black 60%, transparent 99%), linear-gradient(to bottom, black 20%, transparent 90%)',
          WebkitMaskImage: winter ? (home ? WINTER_MASK : WINTER_MASK_UNTERSEITE) : 'linear-gradient(to left, black 60%, transparent 99%), linear-gradient(to bottom, black 20%, transparent 90%)',
          maskComposite: 'intersect',
          WebkitMaskComposite: 'source-in',
        }}
      />
    </div>
    )}
    </>
  )
}
