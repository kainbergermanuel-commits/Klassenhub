'use client'

import { useState } from 'react'
import { pctOf, RingTile, BarRow, StatTooltip, Sparkline } from './statParts'

export interface TeacherStats {
  /** Anwesenheit: heute da (von allen) + Quote der letzten zehn Schultage. */
  anwesenheit: {
    present: number
    total: number
    /** Heute Schultag? Am Wochenende wäre "16 von 16 da" sinnlos. */
    schoolday: boolean
    history: number[]
  }
  /** Hausübungen: abgegebene von möglichen Slots (Kinder × aktive HÜ). */
  homework: {
    submitted: number; slots: number; active: number
    /** Abgabequoten der letzten fälligen HÜ (ältest → neuest) für den Mini-Verlauf. */
    history: number[]
    /** Veränderung in Prozentpunkten gegenüber dem vorigen Messpunkt. */
    trend: number
  }
  /** Abgegeben, aber von den Eltern noch nicht bestätigt. */
  unconfirmed: number
  /** Erinnerungen: gesehene von möglichen (Kinder × bevorstehende). null = keine. */
  reminders: { seen: number; total: number } | null
  /** Bevorstehende Termine + Label des nächsten ("in 3 Tagen"). */
  termine: { count: number; nextLabel: string | null }
  /** Dienste diese Woche: durchgehend erledigt / zugeteilt. null = keine.
   *  `weekStarted` = false am Sonntag, wenn die angezeigte Dienstwoche erst
   *  beginnt — dann wäre "0 von N erledigt" irreführend statt informativ. */
  dienste: { done: number; assigned: number; weekStarted: boolean } | null
}

/**
 * Lehrer-Statistik-Panel für die rechte Nav der Startseite — ersetzt die
 * Klassenziel-("Schatzsuche")-Card durch eine Übersicht der für die Lehrperson
 * relevanten Kennzahlen. Bewusst kollektive Anteile und anonyme Verteilungen,
 * kein Ranking (Prinzip 1/5). Jede Kennzahl trägt einen Erklär-Tooltip, damit
 * "24 %" nicht raten lässt, worauf sich die Zahl bezieht.
 */
export default function TeacherStatsPanel({ stats }: { stats: TeacherStats }) {
  // Umschalter statt zwei gestapelter Kacheln: hält die rechte Spalte kurz.
  const [kachel, setKachel] = useState<'anw' | 'hue'>('anw')
  const att = stats.anwesenheit
  const attPct = pctOf(att.present, att.total)
  const hwPct = pctOf(stats.homework.submitted, stats.homework.slots)
  const remPct = stats.reminders ? pctOf(stats.reminders.seen, stats.reminders.total) : 0
  const dienstePct = stats.dienste && stats.dienste.weekStarted ? pctOf(stats.dienste.done, stats.dienste.assigned) : 0

  return (
    <div className="kh-card p-4">
      <div className="flex items-center gap-2 mb-3.5 px-1">
        <span className="msym text-[19px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>insights</span>
        <h2 className="font-extrabold text-base text-kh-dark">Auf einen Blick</h2>
      </div>

      <div className="seg seg-gruen flex mb-3">
        {(['anw', 'hue'] as const).map(k => (
          <button key={k} type="button" onClick={() => setKachel(k)} className={`flex-1 flex items-center justify-center gap-1 py-1.5 text-[11.5px] font-bold transition-all tap-sm ${kachel === k ? 'seg-an' : ''}`}>
            <span className="msym text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>{k === 'anw' ? 'groups' : 'menu_book'}</span>
            {k === 'anw' ? 'Anwesenheit' : 'Hausübungen'}
          </button>
        ))}
      </div>
      {kachel === 'anw' ? (
        <>
        <StatTooltip
          title="Anwesenheit"
          body={att.schoolday
            ? `${att.present} von ${att.total} Kindern sind heute da. Zu spät oder früher gegangen zählt als da. Der Verlauf zeigt die Anwesenheitsquote der letzten zehn Schultage.`
            : 'Heute ist kein Schultag. Der Verlauf zeigt die Anwesenheitsquote der letzten zehn Schultage.'}
        >
          <RingTile
            href="/anwesenheit"
            icon="groups" iconColor="#4A8FB0" ringColor="#4A8FB0"
            pct={att.schoolday ? attPct : 0}
            value={att.schoolday ? att.present : att.total} small={att.schoolday ? `von ${att.total}` : 'Kinder'}
            label={att.schoolday ? 'heute anwesend' : 'Kein Schultag heute'}
            footer={att.total > 0 && att.history.length >= 2 ? (
              <>
                <div className="text-[11px] font-semibold text-kh-muted mb-0.5">Letzte 10 Schultage</div>
                <Sparkline values={att.history} color="#4A8FB0" />
              </>
            ) : undefined}
          />
        </StatTooltip>

        </>
      ) : (
        <>
        <StatTooltip
          title="Abgabequote der aktiven Hausübungen"
          body={
            stats.homework.active > 0
              ? `${stats.homework.submitted} von ${stats.homework.slots} möglichen Abgaben über ${stats.homework.active} aktive Hausübungen. Von einzelnen Hausübungen ausgenommene Kinder zählen dabei nicht mit. Der Verlauf zeigt die letzten fälligen Hausübungen.`
              : 'Gerade sind keine Hausübungen offen.'
          }
        >
          <RingTile
            href="/hausaufgaben"
            icon="assignment" iconColor="#0F8A82" ringColor="#0F8A82"
            pct={hwPct}
            value={hwPct} suffix="%" small="abgegeben"
            trend={stats.homework.history.length >= 2 ? stats.homework.trend : undefined}
            label={stats.homework.active > 0
              ? `${stats.homework.submitted}/${stats.homework.slots} · ${stats.homework.active} aktiv`
              : 'Keine aktiven HÜ'}
            footer={
              stats.homework.history.length >= 2 ? (
                <>
                  <div className="text-[11px] font-semibold text-kh-muted mb-0.5">
                    Letzte {stats.homework.history.length} fällige HÜ
                  </div>
                  <Sparkline values={stats.homework.history} color="#0F8A82" />
                </>
              ) : undefined
            }
          />
        </StatTooltip>
        </>
      )}

      <div className="h-px bg-kh-border/50 my-3" />

      <div className="flex flex-col gap-0.5">
        {stats.unconfirmed > 0 && (
          <StatTooltip
            title="Warten auf Eltern-Bestätigung"
            body="Diese Abgaben sind da, aber noch nicht von einem Elternteil bestätigt."
          >
            <BarRow
              href="/hausaufgaben"
              icon="hourglass_top" iconColor="#C98A2B" barColor="#E8A020"
              label="Warten auf Bestätigung"
              value={`${stats.unconfirmed}`}
              pct={null}
              accent
            />
          </StatTooltip>
        )}

        {stats.reminders && (
          <StatTooltip
            title="Gesehene Erinnerungen"
            body={`${stats.reminders.seen} von ${stats.reminders.total} möglichen Ansichten (bevorstehende Erinnerungen × Kinder). Ein niedriger Wert heißt meist: die Erinnerung ist noch frisch.`}
          >
            <BarRow
              href="/erinnerungen"
              icon="push_pin" iconColor="#C98A2B" barColor="#E8A020"
              label="Erinnerungen gesehen"
              value={`${remPct}%`}
              pct={remPct}
            />
          </StatTooltip>
        )}

        {stats.dienste && (
          <StatTooltip
            title="Dienste diese Woche"
            body={stats.dienste.weekStarted
              ? `${stats.dienste.done} von ${stats.dienste.assigned} Kindern mit Dienst haben ihn an allen Tagen erledigt.`
              : `${stats.dienste.assigned} Kinder haben einen Dienst. Die Woche beginnt erst am Montag.`}
          >
            <BarRow
              href="/dienste"
              icon="cleaning_services" iconColor="#0F8A82" barColor="#0F8A82"
              label="Dienste erledigt"
              value={stats.dienste.weekStarted ? `${stats.dienste.done}/${stats.dienste.assigned}` : 'startet bald'}
              pct={dienstePct}
            />
          </StatTooltip>
        )}
      </div>

    </div>
  )
}
