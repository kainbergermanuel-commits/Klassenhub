'use client'

import { melde } from '@/components/ui/Meldungen'
import { pruefe, fehlertext } from '@/lib/meldung'
import { useState, useRef, useEffect, useTransition } from 'react'
import { saveClassTimetableEntry, pushClassTimetable } from '@/app/actions/classTimetable'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { subjectShortStyle, SUBJECT_SHORT_CLASSES } from '@/lib/subjectShortFit'
import { slotStart, slotEnd } from '@/lib/lessonTimes'

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr']
const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

interface Entry { day: number; slot: number; subject: string }
interface SubjectOption { label: string; short: string; color: string }
interface Props {
  entries: Entry[]
  subjects: SubjectOption[]
  /** ISO-Zeitstempel des letzten Pushes an die Kinder (null = noch nie). */
  lastPushedAt: string | null
}

/** Standard-Stundenplan der Klasse (Lehrer-Feature): eigenständige, einfachere
 *  Schwester-Komponente zu TimetableGrid (kein HÜ-/Erinnerungs-Badge-Bedarf,
 *  eine Vorlage ist nicht an ein einzelnes Kind gebunden) — dafür mit einem
 *  Push-Button, der die Vorlage an alle Kinder der Klasse verteilt.
 *  Überschreibt dabei bewusst bestehende Einträge der Kinder vollständig
 *  (Manuels Entscheidung: einfach & vorhersehbar), Kinder/Eltern können
 *  danach weiterhin wie gewohnt selbst bearbeiten. */
export default function ClassTimetableEditor({ entries, subjects, lastPushedAt }: Props) {
  const [grid, setGrid] = useState<Map<string, string>>(() => {
    const m = new Map<string, string>()
    for (const e of entries) m.set(`${e.day}-${e.slot}`, e.subject)
    return m
  })
  const [popup, setPopup] = useState<{ day: number; slot: number } | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const popupRef = useRef<HTMLDivElement>(null)

  const [pushing, startPushing] = useTransition()
  const [pushResult, setPushResult] = useState<{ ok: boolean; count?: number } | null>(null)
  const { confirm, dialog } = useConfirm()

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) setPopup(null)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function key(day: number, slot: number) { return `${day}-${slot}` }

  async function select(day: number, slot: number, subject: string | null) {
    const k = key(day, slot)
    setSaving(k)
    setPopup(null)
    setPushResult(null)
    try {
      pruefe(await saveClassTimetableEntry(day, slot, subject ?? ''))
      setGrid(prev => {
        const next = new Map(prev)
        if (subject) next.set(k, subject)
        else next.delete(k)
        return next
      })
    } catch (e) { melde(fehlertext(e, 'Speichern fehlgeschlagen. Bitte noch einmal versuchen.')) }
    setSaving(null)
  }

  async function handlePush() {
    if (grid.size === 0) return
    const ok = await confirm({
      title: 'An alle Kinder senden?',
      message: 'Bestehende, individuell eingetragene Stunden der Kinder werden dabei durch diesen Standard-Stundenplan überschrieben.',
      confirmLabel: 'Senden',
      icon: 'send',
    })
    if (!ok) return
    setPushResult(null)
    startPushing(async () => {
      try {
        const { studentCount } = pruefe(await pushClassTimetable())
        setPushResult({ ok: true, count: studentCount })
      } catch {
        setPushResult({ ok: false })
      }
    })
  }

  const filledSlots = [...grid.keys()].map(k => parseInt(k.split('-')[1]))
  const maxSlot = Math.max(6, ...(filledSlots.length ? filledSlots : [6])) + 1
  const visibleSlots = SLOTS.slice(0, Math.min(maxSlot, 10))

  const currentSubject = popup ? grid.get(key(popup.day, popup.slot)) ?? null : null

  return (
    <div className="overflow-x-auto relative">
      {dialog}
      <table className="w-full border-collapse text-sm table-fixed">
        <thead>
          <tr>
            <th className="w-8 pb-3" />
            {DAYS.map(d => (
              <th key={d} className="pb-3 text-center text-[11px] font-bold text-kh-muted uppercase tracking-wide">{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleSlots.map(slot => (
            <tr key={slot}>
              <td className="pr-2 text-right select-none py-0.5 w-10 align-middle">
                <div className="text-[11px] font-bold text-kh-muted leading-[1.35]">{slot}.</div>
                <div className="text-[9px] font-medium text-kh-muted/70 tabular-nums leading-[1.15]">{slotStart(slot)}</div>
                <div className="text-[9px] font-medium text-kh-muted/45 tabular-nums leading-[1.15]">{slotEnd(slot)}</div>
              </td>
              {DAYS.map((_, di) => {
                const day = di + 1
                const k = key(day, slot)
                const value = grid.get(k) ?? ''
                const isSaving = saving === k
                const subj = subjects.find(s => s.label === value)
                const label = value ? (subj?.short ?? value) : ''

                return (
                  <td key={day} className="p-0.5">
                    <button
                      onClick={() => setPopup({ day, slot })}
                      disabled={isSaving}
                      className={`w-full rounded-lg px-1 py-2.5 font-bold text-center transition min-h-[40px] ${SUBJECT_SHORT_CLASSES} ${
                        value ? 'text-white hover:opacity-75 transition-opacity' : 'bg-transparent text-transparent hover:bg-kh-teal/10 hover:text-kh-teal transition-colors'
                      } disabled:cursor-default`}
                      style={{
                        ...subjectShortStyle(label),
                        ...(value && subj
                          ? { background: `linear-gradient(180deg, ${subj.color}ee 0%, ${subj.color}99 100%)` }
                          : value
                          ? { background: 'linear-gradient(180deg, #6E7E80ee 0%, #6E7E8099 100%)' }
                          : {}),
                      }}
                    >
                      {isSaving ? '…' : value ? label : '+'}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Fach-Popup */}
      {popup && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setPopup(null)} />
          <div
            ref={popupRef}
            className="fixed z-20 bg-white border border-kh-border rounded-2xl shadow-xl p-3 w-[220px]"
            style={{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
          >
            <div className="text-[10px] font-bold text-kh-muted uppercase tracking-wide mb-2 px-1">
              {DAYS[popup.day - 1]}, {popup.slot}. Stunde
            </div>
            <div className="flex flex-col gap-0.5 max-h-[320px] overflow-y-auto">
              {subjects.map(s => (
                <button
                  key={s.short}
                  onClick={() => select(popup.day, popup.slot, s.label)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition hover:bg-kh-page ${
                    currentSubject === s.label ? 'bg-kh-page' : ''
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-[9px] font-extrabold text-white"
                    style={{ background: s.color }}
                  >
                    {s.short.charAt(0)}
                  </span>
                  <span className="text-[13px] font-semibold text-kh-dark">{s.label}</span>
                  {currentSubject === s.label && (
                    <span className="msym text-[14px] text-kh-teal ml-auto">check</span>
                  )}
                </button>
              ))}
            </div>
            {currentSubject && (
              <div className="border-t border-kh-border mt-2 pt-2">
                <button
                  onClick={() => select(popup.day, popup.slot, null)}
                  className="w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold text-kh-muted hover:bg-kh-page transition flex items-center gap-2"
                >
                  <span className="msym text-[15px]">delete</span>
                  Eintrag löschen
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Legende */}
      {(() => {
        const used = subjects.filter(s => [...grid.values()].includes(s.label))
        return used.length > 0 ? (
          <div className="flex flex-wrap gap-x-4 gap-y-2 mt-5 pt-4 border-t border-kh-border">
            {used.map(s => (
              <div key={s.label} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: s.color }} />
                <span className="text-[11px] font-medium text-kh-muted">{s.label}</span>
              </div>
            ))}
          </div>
        ) : null
      })()}

      {/* Push an die Klasse */}
      <div className="mt-6 pt-5 border-t border-kh-border flex items-center gap-3 flex-wrap">
        <button
          onClick={handlePush}
          disabled={pushing || grid.size === 0}
          className="flex items-center gap-2 px-5 py-2.5 rounded-full gradient-teal text-white text-[13px] font-bold hover:brightness-105 transition-[filter,opacity] duration-150 tap disabled:opacity-40"
        >
          <span className="msym text-[16px]">send</span>
          {pushing ? 'Wird gesendet …' : 'An alle Kinder der Klasse senden'}
        </button>
        {pushResult?.ok && (
          <span className="text-[12.5px] font-semibold text-kh-green">
            ✓ An {pushResult.count} {pushResult.count === 1 ? 'Kind' : 'Kinder'} gesendet.
          </span>
        )}
        {pushResult && !pushResult.ok && (
          <span className="text-[12.5px] font-semibold text-kh-red">Fehler beim Senden.</span>
        )}
      </div>
      {/* "Zuletzt gesendet" — Vertrauen/Klarheit über Sessions hinweg. Nach
          einem frischen Push sofort "gerade eben", sonst der gespeicherte
          Zeitpunkt (class_timetable_pushes). */}
      {(pushResult?.ok || lastPushedAt) && (
        <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] text-kh-muted font-medium">
          <span className="msym text-[14px]">schedule</span>
          Zuletzt gesendet: {pushResult?.ok
            ? 'gerade eben'
            : new Date(lastPushedAt!).toLocaleString('de-AT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' })}
        </p>
      )}
    </div>
  )
}
