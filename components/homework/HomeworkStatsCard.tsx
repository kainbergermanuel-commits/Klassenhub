'use client'

import { useId } from 'react'
import { Ring } from '@/components/home/statParts'
import { todayISO, monthLabel } from '@/lib/date'
import type { HomeworkWithStatus, Role } from '@/lib/types'
import { studentCountForHw } from '@/lib/homeworkScope'

interface Props {
  homework: HomeworkWithStatus[]
  stats: { open: number; done: number; missed: number }
  role: Role
  /** IDs statt nur der Anzahl: die Nenner der Lehrer-Quoten werden je
   *  Hausübung gebildet, weil einzelne Kinder von einzelnen HÜ ausgenommen
   *  sein können (siehe lib/homeworkScope.ts). */
  studentIds: string[]
}

/**
 * Statistik-Karte für die HÜ-Seite — für Schüler/Eltern die persönliche
 * Erledigungsquote, für Lehrer die Abgabequote der Klasse. Beide Varianten
 * nutzen kräftige Verlaufsflächen (statt flacher Pastellfarben) für Ring,
 * Chips und Balken, damit die Karte neben dem sonst eher ruhigen Listen-Layout
 * als klarer visueller Anker wirkt.
 */
export default function HomeworkStatsCard({ homework, stats, role, studentIds }: Props) {
  const gradId = useId()
  const published = homework.filter(h => h.status === 'published')
  // Der Ring rechnet über den LAUFENDEN MONAT, nicht über das ganze
  // Schuljahr. Über zehn Monate gemittelt bewegt sich eine Quote kaum noch
  // und sagt nichts mehr darüber, wie es gerade läuft. Die Chips daneben
  // zeigen weiterhin die Gesamtzahlen des Schuljahres.
  const thisMonth = todayISO().slice(0, 7)
  const inMonth = published.filter(h => h.due_date.slice(0, 7) === thisMonth)
  const monthName = monthLabel(`${thisMonth}-01`).split(' ')[0]

  if (role === 'teacher') {
    const totalDone = published.reduce((s, h) => s + (h.completion_count ?? 0), 0)
    // Summe der tatsächlich betroffenen Kinder je HÜ statt Klassenstärke mal
    // Anzahl. Sonst könnte der Ring nie 100 Prozent erreichen, sobald auch nur
    // ein Kind von einer Hausübung ausgenommen ist.
    const monthPossible = inMonth.reduce((n, h) => n + studentCountForHw(h, studentIds), 0)
    const monthDone = inMonth.reduce((s, h) => s + (h.completion_count ?? 0), 0)
    const pct = monthPossible > 0 ? Math.round((monthDone / monthPossible) * 100) : 0

    const bySubject = new Map<string, { name: string; color: string; done: number; possible: number }>()
    for (const hw of published) {
      const entry = bySubject.get(hw.subject) ?? { name: hw.subject, color: hw.subject_color, done: 0, possible: 0 }
      entry.done += hw.completion_count ?? 0
      entry.possible += studentCountForHw(hw, studentIds)
      bySubject.set(hw.subject, entry)
    }
    const subjectRows = Array.from(bySubject.values()).sort((a, b) => b.possible - a.possible)

    return (
      <div className="kh-card p-4 overflow-hidden">
        <GradientDefs id={gradId} />
        <div className="flex items-center gap-2 mb-4">
          <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>insights</span>
          <h2 className="font-extrabold text-base text-kh-dark">Klassen-Statistik <span className="font-semibold text-kh-muted text-[13px]">· {monthName}</span></h2>
        </div>

        <div className="flex items-center gap-4">
          <Ring pct={pct} color={`url(#${gradId}-teal)`}>
            <span className="text-[17px] font-extrabold text-kh-dark tabular-nums leading-none">{monthPossible > 0 ? `${pct}%` : '–'}</span>
            <span className="text-[9px] font-bold text-kh-muted mt-0.5">Abgaben</span>
          </Ring>
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <GradientChip gradient="gradient-amber" icon="pending" fill={0} label="anstehend" value={stats.open} />
            <GradientChip gradient="gradient-teal" icon="fact_check" fill={1} label="Abgaben" value={totalDone} />
            <GradientChip gradient="gradient-slate" icon="event_busy" fill={0} label="vergangen" value={stats.missed} />
          </div>
        </div>

        <p className="text-[10px] text-kh-muted/80 font-medium mt-2.5 leading-snug">
          Ring: laufender Monat · Zahlen rechts: ganzes Schuljahr
        </p>

        {subjectRows.length > 0 && (
          <div className="mt-4 pt-4 border-t border-kh-border/50 flex flex-col gap-2.5">
            {subjectRows.map(row => {
              const rowPct = row.possible > 0 ? Math.round((row.done / row.possible) * 100) : 0
              return (
                <div key={row.name}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="flex items-center gap-1.5 text-[12px] font-semibold text-kh-dark truncate">
                      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: row.color }} />
                      {row.name}
                    </span>
                    <span className="text-[11px] font-bold text-kh-muted flex-shrink-0 tabular-nums">{rowPct}%</span>
                  </div>
                  <div className="w-full h-[5px] rounded-full bg-[#EFE9DC] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${rowPct}%`, background: `linear-gradient(90deg, ${row.color} 0%, ${row.color}99 100%)` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  const monthTotal = inMonth.length
  const donePct = monthTotal > 0 ? Math.round((inMonth.filter(h => h.done).length / monthTotal) * 100) : 0

  const bySubject = new Map<string, { name: string; color: string; done: number; total: number }>()
  for (const hw of published) {
    const entry = bySubject.get(hw.subject) ?? { name: hw.subject, color: hw.subject_color, done: 0, total: 0 }
    entry.total += 1
    if (hw.done) entry.done += 1
    bySubject.set(hw.subject, entry)
  }
  const subjectRows = Array.from(bySubject.values()).sort((a, b) => b.total - a.total)

  return (
    <div className="kh-card p-4 overflow-hidden">
      <GradientDefs id={gradId} />
      <div className="flex items-center gap-2 mb-4">
        <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>insights</span>
        <h2 className="font-extrabold text-base text-kh-dark">Deine Statistik <span className="font-semibold text-kh-muted text-[13px]">· {monthName}</span></h2>
      </div>

      <div className="flex items-center gap-4">
        <Ring pct={donePct} color={`url(#${gradId}-teal)`}>
          <span className="text-[17px] font-extrabold text-kh-dark tabular-nums leading-none">{monthTotal > 0 ? `${donePct}%` : '–'}</span>
          <span className="text-[9px] font-bold text-kh-muted mt-0.5">erledigt</span>
        </Ring>
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <GradientChip gradient="gradient-amber" icon="pending" fill={0} label="offen" value={stats.open} />
          <GradientChip gradient="gradient-teal" icon="check_circle" fill={1} label="erledigt" value={stats.done} />
          <GradientChip gradient="gradient-red" icon="cancel" fill={0} label="versäumt" value={stats.missed} />
        </div>
      </div>

      <p className="text-[10px] text-kh-muted/80 font-medium mt-2.5 leading-snug">
        Ring: laufender Monat · Zahlen rechts: ganzes Schuljahr
      </p>

      {subjectRows.length > 0 && (
        <div className="mt-4 pt-4 border-t border-kh-border/50 flex flex-col gap-2.5">
          {subjectRows.map(row => {
            const pct = row.total > 0 ? Math.round((row.done / row.total) * 100) : 0
            return (
              <div key={row.name}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="flex items-center gap-1.5 text-[12px] font-semibold text-kh-dark truncate">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: row.color }} />
                    {row.name}
                  </span>
                  <span className="text-[11px] font-bold text-kh-muted flex-shrink-0 tabular-nums">{row.done}/{row.total}</span>
                </div>
                <div className="w-full h-[5px] rounded-full bg-[#EFE9DC] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${row.color} 0%, ${row.color}99 100%)` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Unsichtbare SVG-Defs mit den Ring-Verläufen — wird per `url(#id)` von der Ring-Komponente referenziert. */
function GradientDefs({ id }: { id: string }) {
  return (
    <svg width={0} height={0} className="absolute">
      <defs>
        <linearGradient id={`${id}-teal`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0F8A82" />
          <stop offset="100%" stopColor="#3DB5AC" />
        </linearGradient>
      </defs>
    </svg>
  )
}

const GRADIENTS: Record<string, string> = {
  'gradient-teal': 'linear-gradient(135deg, #0F8A82 0%, #3DB5AC 100%)',
  'gradient-amber': 'linear-gradient(135deg, #C98A2B 0%, #E0A94B 100%)',
  'gradient-red': 'linear-gradient(135deg, #C95040 0%, #E08A7C 100%)',
  'gradient-slate': 'linear-gradient(135deg, #6E7E80 0%, #96A3A4 100%)',
}

const CHIP_TON: Record<string, string> = { 'gradient-amber': '#C98A2B', 'gradient-teal': '#0F8A82', 'gradient-slate': '#6E7E80', 'gradient-red': '#C95040' }

/** Zahl-Chip im Glas-Stil: getönte, halbtransparente Fläche statt kräftigem
 *  Vollverlauf, damit die Karte zum übrigen Glas-System passt. */
function GradientChip({ gradient, icon, fill, label, value }: { gradient: keyof typeof GRADIENTS; icon: string; fill: 0 | 1; label: string; value: number }) {
  const c = CHIP_TON[gradient] ?? '#0F8A82'
  return (
    <div
      className="flex items-center gap-2 rounded-xl px-2.5 py-1.5"
      style={{ background: `linear-gradient(${c}1f, ${c}1f), rgba(255,255,255,.6)`, boxShadow: `inset 0 0 0 1px ${c}26` }}
    >
      <span className="msym text-[15px]" style={{ color: c, fontVariationSettings: `'FILL' ${fill}` }}>{icon}</span>
      <span className="text-[13px] font-extrabold tabular-nums" style={{ color: c }}>{value}</span>
      <span className="text-[11.5px] font-semibold text-kh-dark/75">{label}</span>
    </div>
  )
}
