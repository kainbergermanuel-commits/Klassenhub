'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import AnimateIn from '@/components/ui/AnimateIn'
import { AbschnittsBadge, ABSCHNITT_FARBE, Hinweis } from '@/components/ui/Abschnitt'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import AngabeKarte from './AngabeKarte'
import AngabeDialog from './AngabeDialog'
import {
  EINWILLIGUNG, FRAGEN, GRUPPEN, artInfo, brauchtEinwilligung, eigeneAntwort, laeuftBaldAb, schuljahrEnde, stand, teileAngaben,
  type Angabe, type ErlaubnisZeile, type Frage,
} from '@/lib/gutZuWissen'
import { beantworteFrage, loescheAngabe, speichereAngabe } from '@/app/actions/gutZuWissen'

interface Props {
  kind: { id: string; full_name: string }
  klasse: string
  elternId: string
  heute: string
  angaben: Angabe[]
  erlaubnisse: ErlaubnisZeile[]
  lehrer: string[]
  isPreview: boolean
}

const KNOPF = 'min-h-[44px] px-4 rounded-full text-[13.5px] font-bold tap-sm disabled:opacity-50'
const HELL = `${KNOPF} bg-white text-kh-dark ring-1 ring-inset ring-kh-border hover:ring-kh-teal/50`

function tag(iso: string) {
  return new Date(iso).toLocaleDateString('de-AT', { day: 'numeric', month: 'long', timeZone: 'Europe/Vienna' })
}

export default function ElternSeite({ kind, klasse, elternId, heute, angaben, erlaubnisse, lehrer, isPreview }: Props) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const { confirm, dialog } = useConfirm()
  const [formular, setFormular] = useState<{ vorhanden?: Angabe } | null>(null)
  const [laedt, setLaedt] = useState<string | null>(null)
  // Vorschlag angenommen, jetzt noch: im Notfall wichtig?
  const [notfallFrage, setNotfallFrage] = useState<string | null>(null)
  const [fehler, setFehler] = useState<{ wo: string; text: string } | null>(null)
  // Antworten gelten sofort als getippt, bevor der Server geantwortet hat.
  const [getippt, setGetippt] = useState<Record<string, boolean>>({})

  const vorname = kind.full_name.split(' ')[0]
  const { vorschlaege, gueltig, abgelaufen } = teileAngaben(angaben, heute)
  const einwilligung = eigeneAntwort(erlaubnisse, kind.id, EINWILLIGUNG, elternId, heute)
  const eingewilligt = einwilligung?.antwort === true
  const beantwortet = FRAGEN.filter(f => f.key in getippt || stand(erlaubnisse, kind.id, f, heute) !== 'offen').length

  const neuLaden = () => startTransition(() => router.refresh())

  async function tue(id: string, was: () => Promise<{ error?: string }>) {
    setLaedt(id)
    setFehler(null)
    const r = await was().catch(() => ({ error: 'Keine Verbindung. Bitte nochmal versuchen.' }))
    setLaedt(null)
    if (r.error) setFehler({ wo: id, text: r.error })
    else neuLaden()
  }

  async function antworte(f: Frage, antwort: boolean) {
    const vorher = getippt[f.key]
    setGetippt(g => ({ ...g, [f.key]: antwort }))
    setFehler(null)
    const r = await beantworteFrage(kind.id, f.key, antwort).catch(() => ({ error: 'Keine Verbindung. Bitte nochmal versuchen.' }))
    if (r.error) {
      setGetippt(g => {
        const n = { ...g }
        if (vorher === undefined) delete n[f.key]
        else n[f.key] = vorher
        return n
      })
      setFehler({ wo: f.key, text: r.error })
      return
    }
    neuLaden()
  }

  // Gleich übernehmen geht nur mit Einwilligung, sonst öffnet das Formular
  // und fragt danach.
  function uebernehme(a: Angabe, bis: string) {
    if (brauchtEinwilligung(a.art) && !eingewilligt) { setFormular({ vorhanden: a }); return }
    tue(a.id, () => speichereAngabe(a.id, { studentId: kind.id, art: a.art, body: a.body, zusatz: a.zusatz, notfall: a.notfall, bis }, false))
  }

  function nimmAn(a: Angabe) {
    setNotfallFrage(null)
    if (a.valid_until < heute) setFormular({ vorhanden: a })
    else uebernehme(a, a.valid_until)
  }

  async function loesche(a: Angabe) {
    const ok = await confirm({ title: 'Angabe löschen?', message: 'Sie wird sofort und endgültig gelöscht. Lehrpersonen sehen sie dann nicht mehr.', confirmLabel: 'Löschen', tone: 'danger', icon: 'delete' })
    if (ok) tue(a.id, () => loescheAngabe(a.id))
  }

  async function zieheZurueck() {
    const ok = await confirm({
      title: 'Einwilligung zurückziehen?',
      message: 'Was Sie eingetragen oder bestätigt haben, wird sofort und endgültig gelöscht, außer dem Heimweg. Angaben eines anderen Elternteils bleiben, wenn es selbst eingewilligt hat. Die Erlaubnisse für Fotos bleiben, wie sie sind.',
      confirmLabel: 'Zurückziehen', tone: 'danger', icon: 'delete',
    })
    if (ok) tue('einwilligung', () => beantworteFrage(kind.id, EINWILLIGUNG.key, false))
  }

  const fehlerZeile = (wo: string) => fehler?.wo === wo && <p role="alert" className="text-[13px] font-semibold text-[#B23F30] mt-1.5">{fehler.text}</p>

  return (
    <div className="flex flex-col gap-7 max-w-2xl">
      {isPreview && <Hinweis>Vorschau: Hier lässt sich nichts ändern.</Hinweis>}

      {/* Vorschläge der Lehrpersonen */}
      {vorschlaege.length > 0 && (
        <AnimateIn>
          <AbschnittsBadge titel="Dürfen wir uns das merken?" farbe={ABSCHNITT_FARBE.achtung} zahl={vorschlaege.length} icon="lightbulb" />
          <div className="flex flex-col gap-3">
            {vorschlaege.map(a => (
              <div key={a.id} className="kh-card-flat p-4">
                <p className="text-[13.5px] font-medium text-kh-dark/80 mb-2.5">Eine Lehrperson schlägt diese Angabe vor. Sie gilt erst, wenn Sie zustimmen.</p>
                <AngabeKarte a={a} />
                {notfallFrage === a.id ? (
                  <div className="mt-3">
                    <p className="text-[14.5px] font-bold text-kh-dark">Ist das im Notfall wichtig?</p>
                    <p className="text-[13.5px] font-medium text-kh-dark/80 mt-0.5">Dann steht es bei den Lehrpersonen ganz oben. Bitte besprechen Sie es zusätzlich persönlich mit dem Klassenvorstand.</p>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <button disabled={laedt === a.id} onClick={() => nimmAn({ ...a, notfall: true })} className={`${KNOPF} gradient-teal text-white`}>Ja, im Notfall wichtig</button>
                      <button disabled={laedt === a.id} onClick={() => nimmAn({ ...a, notfall: false })} className={HELL}>Nein, nur merken</button>
                    </div>
                  </div>
                ) : (
                <div className="flex flex-wrap gap-2 mt-3">
                  <button disabled={isPreview || laedt === a.id} onClick={() => artInfo(a.art).notfall ? setNotfallFrage(a.id) : nimmAn(a)} className={`${KNOPF} gradient-teal text-white`}>Ja, merken</button>
                  <button disabled={isPreview || laedt === a.id} onClick={() => setFormular({ vorhanden: a })} className={HELL}>Ändern</button>
                  <button disabled={isPreview || laedt === a.id} onClick={() => tue(a.id, () => loescheAngabe(a.id))} className={HELL}>Nein</button>
                </div>
                )}
                {fehlerZeile(a.id)}
              </div>
            ))}
          </div>
        </AnimateIn>
      )}

      {/* Abgelaufen: noch aktuell? */}
      {abgelaufen.length > 0 && (
        <AnimateIn>
          <AbschnittsBadge titel="Noch aktuell?" farbe={ABSCHNITT_FARBE.achtung} zahl={abgelaufen.length} icon="history" />
          <p className="text-[13.5px] font-medium text-kh-dark/75 mb-3">Diese Angaben sind ausgelaufen, Lehrpersonen sehen sie nicht mehr. Ohne Antwort werden sie nach 30 Tagen gelöscht.</p>
          <div className="flex flex-col gap-3">
            {abgelaufen.map(a => (
              <div key={a.id} className="kh-card-flat p-4">
                <AngabeKarte a={a} />
                <div className="flex flex-wrap gap-2 mt-3">
                  <button disabled={isPreview || laedt === a.id}
                    onClick={() => artInfo(a.art).datumPflicht ? setFormular({ vorhanden: a }) : uebernehme(a, schuljahrEnde(heute))}
                    className={`${KNOPF} gradient-teal text-white`}>Gilt weiter</button>
                  <button disabled={isPreview || laedt === a.id} onClick={() => tue(a.id, () => loescheAngabe(a.id))} className={HELL}>Nicht mehr nötig</button>
                </div>
                {fehlerZeile(a.id)}
              </div>
            ))}
          </div>
        </AnimateIn>
      )}

      {/* Angaben */}
      <AnimateIn delay={30}>
        <AbschnittsBadge titel={`Über ${vorname}`} zahl={gueltig.length || undefined} icon="person" />
        <div className="kh-card p-4 sm:p-5">
          <p className="text-[14px] font-medium leading-relaxed text-kh-dark/80">
            Was Lehrpersonen länger wissen sollen: eine Allergie, eine Turnbefreiung, der Heimweg. Die Angaben sind freiwillig. Alles andere passt ins Mitteilungsheft.
          </p>
          {gueltig.length > 0 && (
            <div className="flex flex-col gap-2 mt-4">
              {gueltig.map(a => (
                <div key={a.id}>
                  <AngabeKarte a={a} fuss={laeuftBaldAb(a, heute) ? 'läuft bald aus' : undefined} rechts={
                    <span className="flex flex-shrink-0 -mr-1.5">
                      <button disabled={isPreview} onClick={() => setFormular({ vorhanden: a })} aria-label={`${artInfo(a.art).titel} ändern oder verlängern`} className="w-11 h-11 rounded-full flex items-center justify-center text-kh-muted hover:text-kh-teal disabled:opacity-40">
                        <span className="msym text-[20px]" aria-hidden="true">edit</span>
                      </button>
                      <button disabled={isPreview || laedt === a.id} onClick={() => loesche(a)} aria-label={`${artInfo(a.art).titel} löschen`} className="w-11 h-11 -ml-1 rounded-full flex items-center justify-center text-kh-muted hover:text-[#B23F30] disabled:opacity-40">
                        <span className="msym text-[20px]" aria-hidden="true">delete</span>
                      </button>
                    </span>
                  } />
                  {fehlerZeile(a.id)}
                </div>
              ))}
            </div>
          )}
          <button disabled={isPreview} onClick={() => setFormular({})} className="mt-4 w-full min-h-[48px] rounded-full gradient-teal text-white text-[15px] font-bold flex items-center justify-center gap-1.5 tap disabled:opacity-50">
            <span className="msym text-[20px]" aria-hidden="true">add</span>Angabe machen
          </button>
          <Sichtbar lehrer={lehrer} klasse={klasse} />
          {eingewilligt && (
            <div className="mt-2 text-[13px] font-medium text-kh-muted">
              Gesundheitsangaben: Einwilligung vom {tag(einwilligung!.answered_at)}.{' '}
              <button disabled={isPreview || laedt === 'einwilligung'} onClick={zieheZurueck} className="font-bold text-kh-teal underline underline-offset-2 py-2 disabled:opacity-50">Zurückziehen</button>
              {fehlerZeile('einwilligung')}
            </div>
          )}
        </div>
      </AnimateIn>

      {/* Erlaubnisse */}
      <AnimateIn delay={60}>
        <div id="erlaubnisse" className="scroll-mt-20" />
        <AbschnittsBadge titel="Erlaubnisse" icon="photo_camera" />
        <div className="kh-card p-4 sm:p-5">
          <p className="text-[14px] font-medium leading-relaxed text-kh-dark/80">
            Jede Zeile gilt für sich, bis zum Ende des Schuljahres. Was offen bleibt, zählt als Nein. Sie können jede Antwort jederzeit ändern, Ihrem Kind entsteht dadurch kein Nachteil.
          </p>
          <p className="text-[13.5px] font-bold text-kh-dark mt-3" aria-live="polite">
            {beantwortet === FRAGEN.length ? 'Alles beantwortet, danke!' : `${beantwortet} von ${FRAGEN.length} beantwortet`}
          </p>
          <div className="h-1.5 rounded-full bg-kh-border/70 mt-1.5 overflow-hidden" aria-hidden="true">
            <div className="h-full rounded-full gradient-teal transition-[width] duration-300" style={{ width: `${(beantwortet / FRAGEN.length) * 100}%` }} />
          </div>

          {GRUPPEN.map(g => (
            <section key={g.key} className="mt-5">
              <h3 className="flex items-center gap-1.5 text-[14px] font-extrabold text-kh-dark">
                <span className="msym text-[18px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{g.icon}</span>{g.titel}
              </h3>
              <div className="divide-y divide-kh-border/70">
                {FRAGEN.filter(f => f.gruppe === g.key).map(f => {
                  const eigene = eigeneAntwort(erlaubnisse, kind.id, f, elternId, heute)
                  const wert = getippt[f.key] ?? eigene?.antwort
                  // Auch das Ja des anderen Elternteils: dann kann es schon Bilder geben.
                  const zurueckgezogen = wert === false && erlaubnisse.some(z => z.frage === f.key && z.antwort && (!eigene || eigene.antwort || z.answered_at < eigene.answered_at))
                  const gesamt = stand(erlaubnisse, kind.id, f, heute)
                  const andere = wert === true && gesamt === 'nein' && eigene?.antwort === true
                  const frueher = wert === undefined
                    ? [...erlaubnisse].reverse().find(z => z.frage === f.key && z.answered_by === elternId && z.valid_until < heute)
                    : undefined
                  return (
                    <div key={f.key} className="py-3">
                      <div className="flex items-center gap-3">
                        <p id={`f-${f.key}`} className="flex-1 min-w-0 text-[14.5px] font-medium leading-snug text-kh-dark">{f.text}</p>
                        <div role="group" aria-labelledby={`f-${f.key}`} className="flex flex-shrink-0 rounded-full ring-1 ring-inset ring-kh-border bg-white p-0.5">
                          {([true, false] as const).map(w => (
                            <button key={String(w)} disabled={isPreview} aria-pressed={wert === w} onClick={() => { if (wert !== w) antworte(f, w) }}
                              className={`min-w-[52px] min-h-[44px] rounded-full text-[14px] font-bold transition-colors tap-sm ${wert === w ? (w ? 'bg-kh-teal text-white' : 'bg-kh-dark text-white') : 'text-kh-muted hover:text-kh-dark'}`}>
                              {w ? 'Ja' : 'Nein'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="text-[12.5px] font-medium text-kh-muted mt-0.5">
                        {wert === undefined
                          ? gesamt !== 'offen' ? `Gilt als ${gesamt === 'ja' ? 'Ja' : 'Nein'}: Ein anderes Elternteil hat geantwortet.`
                          : frueher ? `Offen. Letztes Mal: ${frueher.antwort ? 'Ja' : 'Nein'}` : 'Offen, zählt als Nein'
                          : f.key in getippt && eigene?.antwort !== wert ? 'Wird gespeichert…' : eigene ? `${eigene.antwort ? 'Ja' : 'Nein'} seit ${tag(eigene.answered_at)}` : ''}
                      </p>
                      {zurueckgezogen && <p className="text-[12.5px] font-medium text-kh-dark/75 mt-0.5">Gilt ab jetzt als Nein. Digitale Bilder werden entfernt. Was schon gedruckt ist, lässt sich nicht zurückholen.</p>}
                      {andere && <p className="text-[12.5px] font-semibold text-[#8A5E14] mt-0.5">Gilt derzeit als Nein: Ein anderes Elternteil hat Nein gewählt.</p>}
                      {fehlerZeile(f.key)}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </AnimateIn>

      {formular && (
        <AngabeDialog
          rolle="parent" kinder={[kind]} heute={heute} vorhanden={formular.vorhanden} eingewilligt={eingewilligt}
          onClose={() => setFormular(null)}
          onFertig={() => { setFormular(null); neuLaden() }}
        />
      )}
      {dialog}
    </div>
  )
}

function Sichtbar({ lehrer, klasse }: { lehrer: string[]; klasse: string }) {
  return (
    <details className="mt-3 text-[13px] font-medium text-kh-muted group">
      <summary className="min-h-[44px] flex items-center gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="msym text-[18px]" aria-hidden="true">visibility</span>
        <span className="flex-1">Sichtbar für {lehrer.length === 1 ? 'die Lehrperson' : `die ${lehrer.length || ''} Lehrpersonen`} der {klasse}. Kinder und Eltern anderer Kinder sehen nichts.</span>
        <span className="msym text-[18px] transition-[rotate] group-open:rotate-180" aria-hidden="true">expand_more</span>
      </summary>
      <p className="pl-[26px] pb-1 text-kh-dark/80 leading-relaxed">{lehrer.join(', ')}</p>
    </details>
  )
}
