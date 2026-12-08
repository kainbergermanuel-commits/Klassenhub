'use client'

/**
 * Eltern-Startseite in der neuen Richtung (Testgelände, lib/vorschau.ts).
 *
 * Grundsatz: mitwissen, nicht kontrollieren (siehe lib/elternWoche.ts).
 * Reihenfolge am Handy:
 *   1. Für Sie: was Eltern selbst tun (HÜ gesehen, Unterschrift/Geld,
 *      Elternabend, schulfrei) und was gut zu wissen ist (Schularbeit,
 *      offen gebliebene HÜ). Ruhig, wenn nichts ansteht.
 *   2. Anwesenheit: Abwesenheit melden (morgens schnell erreichbar).
 *   3. Woche des Kindes: derselbe Fünf-Tage-Blick wie beim Kind, nur lesend.
 *   4. Stundenplan.
 *   5. Danach: Termine und Erinnerungen getrennt.
 * Keine Vala, keine Flammen, keine Etappen.
 */

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { greeting } from '@/lib/date'
import { eventCategoryMeta } from '@/lib/eventCategories'
import { confirmHomeworkCompletion, confirmAllHomeworkCompletions } from '@/app/actions/confirmHomeworkCompletion'
import AnimateIn from '@/components/ui/AnimateIn'
import Avatar from '@/components/ui/Avatar'
import AnnouncementCard from '@/components/home/AnnouncementCard'
import PushPromptCard from '@/components/home/PushPromptCard'
import HeuteAgenda, { type AgendaData } from '@/components/home/HeuteAgenda'
import AttendanceParentCard, { type ChildAbsenceEntry } from '@/components/home/AttendanceParentCard'
import type { PendingConfirmation } from '@/components/home/ParentHwConfirmList'
import type { MyDuty } from '@/components/home/DutyModule'
import { planeWoche, type WocheEingabe } from '@/lib/woche'
import { elternHinweise, hatHinweise, elternGrund } from '@/lib/elternWoche'
import { WochenKarte, SpaeterKarte, tagKurz, tagLang } from './teile'

interface Props {
  fullName: string
  child: { name: string; color: string; seed: string | null; hairColor: string | null; skinColor: string | null }
  className: string
  heute: string
  eingabe: Omit<WocheEingabe, 'heute'>
  myDuties: MyDuty[]
  dutyConfirmableUntil: number
  pendingConfirmations: PendingConfirmation[]
  nudgedHomeworkIds: string[]
  absences: ChildAbsenceEntry[]
  agenda: AgendaData
  showPushPrompt: boolean
  isPreview: boolean
}

/** Genitiv ohne „Alexs“: nach s, ß, x, z nur ein Apostroph. */
function genitiv(name: string) {
  return /[sßxz]$/i.test(name) ? `${name}’` : `${name}s`
}

const KACHEL = 'flex items-center gap-3 rounded-xl bg-[#FAF8F3] px-3 py-2.5 ring-1 ring-inset ring-[#7C8A89]/20'

// ─── HÜ gesehen ─────────────────────────────────────────────────────────────
// Die bisherige „Bestätigung“ bleibt (Verbindlichkeit zwischen Schule und
// Zuhause, die Lehrperson sieht sie), heißt aber „Gesehen“: Eltern bestätigen,
// dass sie es mitbekommen haben, nicht die Qualität. Keine Flammen mehr.

function GesehenListe({ items: offen, childFirst, nudged, isPreview, onGesehen }: { items: PendingConfirmation[]; childFirst: string; nudged: Set<string>; isPreview: boolean; onGesehen: (ids: string[]) => void }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [laedt, setLaedt] = useState<string | null>(null)
  const [fehler, setFehler] = useState(false)
  if (offen.length === 0) return null

  async function bestaetige(ids: string[], key: string) {
    setLaedt(key)
    setFehler(false)
    try {
      if (!isPreview) {
        if (ids.length === 1) await confirmHomeworkCompletion(ids[0], offen[0].student_id)
        else await confirmAllHomeworkCompletions(ids, offen[0].student_id)
      }
      onGesehen(ids)
      if (!isPreview) startTransition(() => router.refresh())
    } catch {
      setFehler(true)
    } finally {
      setLaedt(null)
    }
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <p className="text-[13.5px] font-bold text-kh-dark flex-1 min-w-0">
          {offen.length === 1 ? `${childFirst} hat eine HÜ erledigt.` : `${childFirst} hat ${offen.length} HÜ erledigt.`}
          <span className="font-medium text-kh-muted"> Haben Sie es gesehen?</span>
        </p>
        {offen.length > 1 && (
          <button
            onClick={() => bestaetige(offen.map(o => o.homework_id), '__alle__')}
            disabled={laedt !== null}
            className="flex-shrink-0 flex items-center gap-1 rounded-full px-3 h-9 text-[12px] font-bold bg-kh-teal/10 text-kh-teal tap-sm disabled:opacity-60"
          >
            <span className="msym text-[16px]" style={{ fontVariationSettings: "'FILL' 1" }}>done_all</span>
            {laedt === '__alle__' ? '…' : 'Alle gesehen'}
          </button>
        )}
      </div>
      {fehler && <p className="text-[12.5px] font-semibold text-[#C95040] mb-2">Nicht gespeichert. Bitte nochmal tippen.</p>}
      <div className="flex flex-col gap-2">
        {offen.map(item => (
          <div key={item.homework_id} className={KACHEL}>
            <div
              className="w-9 h-9 rounded-[10px] flex items-center justify-center font-extrabold text-[13px] text-white flex-shrink-0"
              style={{ background: `linear-gradient(135deg, ${item.subject_color}ee 0%, ${item.subject_color}99 100%)` }}
            >
              {item.subject_short}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[14px] text-kh-dark truncate">{item.title}</div>
              <div className="text-[13px] font-semibold text-kh-muted mt-0.5 truncate">
                {nudged.has(item.homework_id) ? `${childFirst} bittet darum · ` : ''}{item.subject}
              </div>
            </div>
            <button
              onClick={() => bestaetige([item.homework_id], item.homework_id)}
              disabled={laedt !== null}
              aria-label={`${item.title}: gesehen`}
              className="flex-shrink-0 flex items-center gap-1 rounded-full px-3 h-9 text-[12px] font-bold bg-white text-kh-muted ring-1 ring-kh-border hover:text-kh-teal tap-sm disabled:opacity-60"
            >
              <span className="msym text-[16px]">visibility</span>
              {laedt === item.homework_id ? '…' : 'Gesehen'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── 1. Für Sie ─────────────────────────────────────────────────────────────

function Abschnitt({ titel, farbe, zahl, children }: { titel: string; farbe: string; zahl?: number; children: React.ReactNode }) {
  // Gleiche Abschnitts-Badge wie auf der Kinderseite: getönte Pille, feine
  // Linie ab dem Badge-Ende.
  return (
    <div>
      <div className="flex items-center mb-2">
        <span className="inline-flex flex-shrink-0 items-center gap-2 rounded-full pl-3 pr-1 py-1" style={{ background: `${farbe}14`, boxShadow: `inset 0 0 0 1px ${farbe}26` }}>
          <span className="text-[12.5px] font-extrabold tracking-tight" style={{ color: farbe }}>{titel}</span>
          {zahl !== undefined
            ? <span className="min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white" style={{ background: farbe }}>{zahl}</span>
            : <span className="w-5 h-5 rounded-full flex items-center justify-center" style={{ background: `${farbe}24` }}><span className="msym text-[13px]" style={{ color: farbe, fontVariationSettings: "'FILL' 1" }}>info</span></span>}
        </span>
        <span aria-hidden className="flex-1 h-px origin-left scale-y-50" style={{ background: `linear-gradient(90deg, ${farbe}4d, ${farbe}0d)` }} />
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  )
}

function FuerSieKarte({ childFirst, hinweise, pending, nudged, isPreview }: {
  childFirst: string
  hinweise: ReturnType<typeof elternHinweise>
  pending: PendingConfirmation[]
  nudged: Set<string>
  isPreview: boolean
}) {
  const { zuTun, gutZuWissen } = hinweise
  // „Gesehen“ hier gehalten, damit Anzahl und leerer Zustand sofort stimmen
  // (auch in der Vorschau, wo nichts gespeichert wird).
  const [gesehen, setGesehen] = useState<Set<string>>(new Set())
  const offenHue = pending.filter(i => !gesehen.has(i.homework_id))
  const nichts = offenHue.length === 0 && !hatHinweise(hinweise)
  const zuTunZahl = offenHue.length + zuTun.erinnerungen.length + zuTun.termine.length
  const zuTunDa = zuTunZahl > 0
  const wissenDa = gutZuWissen.pruefungen.length + gutZuWissen.ferien.length + gutZuWissen.versaeumt.length > 0

  return (
    <section className="home-glass glass-dicht relative overflow-hidden rounded-2xl p-5 shadow-[0_8px_16px_rgba(20,40,45,.10)]" style={{ background: 'linear-gradient(135deg, #FBF9F3 0%, #FEFEFC 100%)' }}>
      <h2 className="flex items-center gap-2 font-extrabold text-base text-kh-dark mb-3">
        <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }}>family_restroom</span>
        Für Sie
      </h2>

      {nichts ? (
        <p className="flex items-center gap-2 text-[14px] font-medium text-kh-dark/75">
          <span className="msym text-[20px] text-kh-green" style={{ fontVariationSettings: "'FILL' 1" }}>task_alt</span>
          Gerade ist nichts für Sie zu tun.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {zuTunDa && (
            <Abschnitt titel="Zu tun" farbe="#0F8A82" zahl={zuTunZahl}>
              <GesehenListe items={offenHue} childFirst={childFirst} nudged={nudged} isPreview={isPreview} onGesehen={ids => setGesehen(prev => new Set([...prev, ...ids]))} />
              {zuTun.erinnerungen.map(r => (
                <div key={r.id} className={KACHEL}>
                  <div className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0 bg-[#F8ECD6]">
                    <span className="msym text-[20px] text-kh-amber" style={{ fontVariationSettings: "'FILL' 1" }}>push_pin</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[14px] text-kh-dark truncate">{r.title}</div>
                    <div className="text-[13px] font-semibold text-kh-muted mt-0.5 truncate">{elternGrund(r)} · {tagKurz(r.date)}</div>
                  </div>
                </div>
              ))}
              {zuTun.termine.map(t => {
                const meta = eventCategoryMeta(t.category)
                return (
                  <div key={t.id} className={KACHEL}>
                    <div className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ background: `${meta.color}1f` }}>
                      <span className="msym text-[20px]" style={{ color: meta.color, fontVariationSettings: "'FILL' 1" }}>{meta.icon}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-[14px] text-kh-dark truncate">{t.title}</div>
                      <div className="text-[13px] font-semibold text-kh-muted mt-0.5 truncate">
                        {meta.label} · {tagLang(t.start_date)}{!t.all_day && t.start_time ? `, ${t.start_time.slice(0, 5)}` : ''}
                      </div>
                    </div>
                  </div>
                )
              })}
            </Abschnitt>
          )}

          {wissenDa && (
            <Abschnitt titel="Gut zu wissen" farbe="#5B7A99">
              {gutZuWissen.pruefungen.length > 0 && (
                <div className={`${KACHEL} items-start`}>
                  <div className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ background: `${eventCategoryMeta(gutZuWissen.pruefungen[0].category).color}1f` }}>
                    <span className="msym text-[20px]" style={{ color: eventCategoryMeta(gutZuWissen.pruefungen[0].category).color, fontVariationSettings: "'FILL' 1" }}>{eventCategoryMeta(gutZuWissen.pruefungen[0].category).icon}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    {gutZuWissen.pruefungen.map(t => (
                      <div key={t.id} className="flex items-baseline gap-2 font-semibold text-[14px] text-kh-dark">
                        <span className="truncate">{t.title}</span>
                        <span className="flex-shrink-0 text-[13px] text-kh-muted">{tagKurz(t.start_date)}</span>
                      </div>
                    ))}
                    <p className="text-[13px] font-medium text-kh-muted mt-1 leading-snug">
                      {childFirst} übt in den Tagen davor täglich kurz. Abfragen hilft, ist aber kein Muss.
                    </p>
                  </div>
                </div>
              )}
              {gutZuWissen.ferien.map(t => {
                const meta = eventCategoryMeta(t.category)
                return (
                  <div key={t.id} className={KACHEL}>
                    <div className="w-9 h-9 rounded-[10px] flex items-center justify-center flex-shrink-0" style={{ background: `${meta.color}1f` }}>
                      <span className="msym text-[20px]" style={{ color: meta.color, fontVariationSettings: "'FILL' 1" }}>{meta.icon}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-[14px] text-kh-dark truncate">{t.title}</div>
                      <div className="text-[13px] font-semibold text-kh-muted mt-0.5 truncate">ab {tagLang(t.start_date)}</div>
                    </div>
                  </div>
                )
              })}
              {gutZuWissen.versaeumt.length > 0 && (
                <div className="flex items-start gap-2.5 rounded-xl bg-[#F1EEE7] px-3 py-2.5 ring-1 ring-inset ring-[#7C8A89]/20">
                  <span className="msym text-[18px] text-kh-muted flex-shrink-0 mt-px">history</span>
                  <p className="text-[13px] font-medium text-kh-dark/80 leading-snug">
                    {gutZuWissen.versaeumt.length === 1
                      ? <>Eine Hausübung ist offen geblieben („{gutZuWissen.versaeumt[0].title}“).</>
                      : <>{gutZuWissen.versaeumt.length} Hausübungen sind offen geblieben.</>}
                    {' '}Bei Fragen hilft das <Link href="/mitteilungsheft" className="font-semibold text-kh-teal hover:underline active:opacity-60">Mitteilungsheft</Link>.
                  </p>
                </div>
              )}
            </Abschnitt>
          )}
        </div>
      )}
    </section>
  )
}

// ─── Seite ──────────────────────────────────────────────────────────────────

export default function ElternWocheHome(p: Props) {
  const childFirst = p.child.name.split(' ')[0]
  const familie = p.fullName.split(' ').slice(-1)[0]
  const nudged = useMemo(() => new Set(p.nudgedHomeworkIds), [p.nudgedHomeworkIds])
  const plan = useMemo(() => planeWoche({ ...p.eingabe, heute: p.heute }), [p.eingabe, p.heute])
  const hinweise = useMemo(
    () => elternHinweise(plan, { erinnerungen: p.eingabe.erinnerungen, termine: p.eingabe.termine }, p.heute),
    [plan, p.eingabe, p.heute],
  )

  return (
    <>
      <header className="mb-5">
        <div className="flex items-center gap-3 min-w-0 max-md:pr-16">
          <div className="rounded-full flex-shrink-0 bg-white" style={{ boxShadow: '0 0 0 2px rgba(255,255,255,.9), 0 2px 8px rgba(20,40,45,.18)' }}>
            <Avatar name={p.child.name} color={p.child.color} seed={p.child.seed} hairColor={p.child.hairColor} skinColor={p.child.skinColor} size={42} />
          </div>
          <h1 className="text-[26px] max-md:text-[22px] font-extrabold text-kh-dark tracking-tight min-w-0">{greeting()}, Familie {familie}!</h1>
        </div>
        <p className="text-sm text-kh-muted font-medium mt-1 truncate">{tagLang(p.heute)} · {childFirst}, {p.className}</p>
      </header>

      <AnnouncementCard />
      {p.showPushPrompt && <PushPromptCard variante="leiste" />}

      <div className="grid lg:grid-cols-[1fr_340px] gap-5 lg:gap-0 items-start">
        <div className="flex flex-col gap-5 min-w-0 lg:pr-6">
          <AnimateIn delay={20}>
            <FuerSieKarte childFirst={childFirst} hinweise={hinweise} pending={p.pendingConfirmations} nudged={nudged} isPreview={p.isPreview} />
          </AnimateIn>
          {/* Anwesenheit am Handy gleich unter „Für Sie“: wer ein krankes Kind
              meldet, tut das morgens in Eile. Am Desktop steht sie rechts. */}
          <div className="lg:hidden">
            <AttendanceParentCard childFirstName={childFirst} upcomingEntries={p.absences} today={p.heute} glas />
          </div>
          <AnimateIn delay={60}>
            <WochenKarte
              titel={`${genitiv(childFirst)} Woche`}
              tage={plan.tage}
              fortschritt={plan.hueImFenster}
              duties={p.myDuties}
              confirmableUntil={p.dutyConfirmableUntil}
              isPreview={p.isPreview}
              dienstNurLesen
            />
          </AnimateIn>
          <AnimateIn delay={90}>
            <HeuteAgenda data={p.agenda} />
          </AnimateIn>
        </div>

        <div className="relative min-w-0">
          <div className="home-glass-panel glass-spalte flex flex-col gap-5 lg:bg-[#EDE9DF] lg:rounded-2xl lg:p-5 lg:sticky lg:top-7">
            <div className="max-lg:hidden">
              <AttendanceParentCard childFirstName={childFirst} upcomingEntries={p.absences} today={p.heute} glas />
            </div>
            <AnimateIn delay={130}>
              <SpaeterKarte termine={plan.spaeter.termine} erinnerungen={plan.spaeter.erinnerungen} />
            </AnimateIn>
          </div>
        </div>
      </div>
    </>
  )
}
