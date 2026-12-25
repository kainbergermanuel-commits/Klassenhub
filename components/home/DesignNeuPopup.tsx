'use client'

import { useEffect, useState } from 'react'

/** Bis wann das Popup erscheint. Danach rendert es nichts mehr. Zum
 *  endgültigen Aufräumen: Datei löschen und die Einbindungen in den
 *  Startseiten (TeacherHome, ParentHome, StudentHome, MeineWocheHome,
 *  ElternWocheHome) entfernen. */
const SICHTBAR_BIS = '2027-01-10'

export type DesignVariante = 'lehrer' | 'eltern' | 'kind' | 'eltern-woche' | 'kind-woche'

/** Eigener Schlüssel je Variante, niemals wiederverwenden (siehe
 *  FeatureAnnouncePopup): wer in der Rollen-Vorschau den Elterntext
 *  wegklickt, soll den eigenen trotzdem sehen. */
const KEY = (v: DesignVariante) => `kh-design-dez26-${v}`

type Punkt = { icon: string; farbe: string; titel: string; text: string }

const GLAS: Punkt = {
  icon: 'auto_awesome', farbe: '#0F8A82', titel: 'Ruhiger, heller Look',
  text: 'Alle Karten sind jetzt leicht durchscheinend und überall gleich gestaltet. Umschalter wie „Heute / Woche“ haben eine neue, weichere Form.',
}
const WINTER: Punkt = {
  icon: 'ac_unit', farbe: '#5B7A99', titel: 'Winterbild auf allen Seiten',
  text: 'Bis 6. Jänner begleitet das Winterbild alle Seiten, nicht mehr nur die Startseite.',
}

const PUSH_ELTERN: Punkt = {
  icon: 'notifications', farbe: '#C98A2B', titel: 'Mehr Benachrichtigungen, wenn Sie wollen',
  text: 'Neu: ein Hinweis bei neuen Erinnerungen und um 18 Uhr eine Nachricht mit allem für morgen. Unter Einstellungen → Benachrichtigungen wählen Sie selbst, was kommt. Zwischen 20 und 7 Uhr ist Ruhe.',
}
const PUSH_LEHRER: Punkt = {
  icon: 'notifications', farbe: '#C98A2B', titel: 'Morgen-Briefing aufs Handy',
  text: 'An Schultagen um 7:15 kurz zusammengefasst: Abmeldungen, offene Meldungen, Ihre Aufsichten, Schularbeiten. Ein- und ausschalten unter Einstellungen → Benachrichtigungen.',
}

const INHALT: Record<DesignVariante, { titel: string; punkte: Punkt[] }> = {
  lehrer: {
    titel: 'Die Startseite ist aufgeräumt',
    punkte: [
      { icon: 'dashboard', farbe: '#0F8A82', titel: 'Weniger, dafür klarer', text: 'Termine und Erinnerungen haben eigene Karten und zeigen nur das Nächste. Mehr gibt es per Aufklappen.' },
      { icon: 'groups', farbe: '#4A8FB0', titel: 'Anwesenheit auf einen Blick', text: 'Unter „Auf einen Blick“ stehen jetzt Anwesenheit und Hausübungen zum Umschalten. Die Reise-Anzeige des Abenteuers ist von der Startseite verschwunden.' },
      { icon: 'supervisor_account', farbe: '#4A8FB0', titel: 'Neuer Reiter „Aufsichten“', text: 'In der Agenda sehen Sie alle Gangaufsichten der Woche auf einmal.' },
      PUSH_LEHRER,
      GLAS,
    ],
  },
  eltern: { titel: 'Neu in ClassHaven', punkte: [PUSH_ELTERN, GLAS, WINTER] },
  kind: { titel: 'ClassHaven sieht frischer aus', punkte: [GLAS, WINTER] },
  'eltern-woche': {
    titel: 'Ihre neue Startseite',
    punkte: [
      { icon: 'checklist', farbe: '#0F8A82', titel: 'Was ist für Sie zu tun?', text: 'Ganz oben steht, was Ihre Aufmerksamkeit braucht: Unterschriften, Geld, Elternbriefe. Darunter, was gut zu wissen ist.' },
      { icon: 'visibility', farbe: '#5B7A99', titel: 'Gesehen statt bestätigt', text: 'Auf der Startseite tippen Sie bei Hausübungen nur noch „Gesehen“. Erledigen und abhaken macht Ihr Kind selbst.' },
      PUSH_ELTERN,
    ],
  },
  'kind-woche': {
    titel: 'Deine neue Startseite',
    punkte: [
      { icon: 'today', farbe: '#0F8A82', titel: 'Deine Woche', text: 'Oben steht, was heute dran ist. Darunter, was du heute üben kannst und was danach kommt.' },
      { icon: 'local_fire_department', farbe: '#E06B2B', titel: 'Lass deine Flamme wachsen', text: 'Machst du alle Hausübungen einer Woche, wächst deine Flamme. Tipp auf das kleine Lagerfeuer, dann siehst du, wie es geht.' },
      GLAS,
    ],
  },
}

/** Steht dieser Hinweis gerade an? Andere Popups warten dann (GutZuWissenPopup).
 *  Wirft bei gesperrtem Speicher, das fangen die Aufrufer ab. */
export function designNeuSteht(variante: DesignVariante): boolean {
  if (new Date() > new Date(`${SICHTBAR_BIS}T23:59:59`)) return false
  return localStorage.getItem(KEY(variante)) !== 'weg'
}

/**
 * Einmaliger Hinweis auf die Design-Änderungen vom Dezember 2026. Muster wie
 * FeatureAnnouncePopup: hartkodiert, befristet, pro Gerät gemerkt.
 * Vorbelegt auf „versteckt“, damit es bei allen, die es schon kennen, nicht
 * kurz aufblitzt.
 */
export default function DesignNeuPopup({ variante }: { variante: DesignVariante }) {
  const [zeigen, setZeigen] = useState(false)

  useEffect(() => {
    try {
      if (designNeuSteht(variante)) setZeigen(true)
    } catch {
      // Gesperrter Speicher: lieber gar nicht zeigen als bei jedem Aufruf.
    }
  }, [variante])

  function weg() {
    setZeigen(false)
    try { localStorage.setItem(KEY(variante), 'weg') } catch { /* siehe oben */ }
  }

  if (!zeigen) return null
  const t = INHALT[variante]

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-kh-dark/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="design-neu-titel"
    >
      <div className="modal-panel w-full max-w-[380px] max-h-[90vh] overflow-y-auto ohne-scrollbalken rounded-3xl p-5 bg-white/90 backdrop-blur-xl ring-1 ring-white/70 shadow-[0_20px_50px_rgba(20,40,45,.35)]">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold text-kh-teal bg-kh-teal/10">
            <span className="msym text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>auto_awesome</span>
            Neu in ClassHaven
          </span>
          <h2 id="design-neu-titel" className="font-extrabold text-[19px] leading-snug text-kh-dark mt-3">{t.titel}</h2>
        </div>

        <div className="flex flex-col gap-2 mt-4">
          {t.punkte.map(p => (
            <div key={p.titel} className="flex gap-3 items-start rounded-2xl px-3 py-2.5 bg-white/70 ring-1 ring-kh-border/40">
              <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `${p.farbe}1a`, color: p.farbe }}>
                <span className="msym text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>{p.icon}</span>
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-extrabold text-kh-dark leading-snug">{p.titel}</div>
                <div className="text-[12.5px] text-kh-muted font-medium leading-relaxed mt-0.5">{p.text}</div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={weg}
          className="mt-4 w-full px-4 py-2.5 rounded-full gradient-teal text-white text-[13.5px] font-extrabold hover:brightness-105 transition-[filter,opacity] duration-150 tap"
        >
          Alles klar
        </button>
      </div>
    </div>
  )
}
