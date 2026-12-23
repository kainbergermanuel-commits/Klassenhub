'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import AnimateIn from '@/components/ui/AnimateIn'
import { AbschnittsBadge, ABSCHNITT_FARBE, Hinweis } from '@/components/ui/Abschnitt'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import AngabeKarte from './AngabeKarte'
import AngabeDialog from './AngabeDialog'
import {
  EINWILLIGUNG, FOTO_RAHMEN, FRAGEN, artInfo, brauchtEinwilligung, eigeneAntwort, laeuftBaldAb, schuljahrEnde, stand, teileAngaben,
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

const KNOPF = 'min-h-[44px] px-4 rounded-full text-[14px] font-bold tap-sm disabled:opacity-50'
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

  const allesBeantwortet = FRAGEN.every(f => f.key in getippt || stand(erlaubnisse, kind.id, f, heute) !== 'offen')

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
    <div className="max-w-2xl xl:max-w-none">
      {isPreview && <Hinweis className="mb-5">Vorschau: Hier lässt sich nichts ändern.</Hinweis>}
      {/* Am Rechner nebeneinander, sonst bliebe das rechte Drittel leer. */}
      <div className="grid gap-7 xl:grid-cols-2 xl:items-start">
      <div className="flex flex-col gap-7 min-w-0">

      {/* Vorschläge der Lehrpersonen */}
      {vorschlaege.length > 0 && (
        <AnimateIn>
          <AbschnittsBadge titel="Dürfen wir uns das merken?" farbe={ABSCHNITT_FARBE.achtung} zahl={vorschlaege.length} icon="lightbulb" />
          <div className="flex flex-col gap-3">
            {vorschlaege.map(a => (
              <div key={a.id} className="kh-card-flat p-4">
                <p className="text-[14px] font-medium text-kh-dark/80 mb-2.5">Eine Lehrperson schlägt diese Angabe vor. Sie gilt erst, wenn Sie zustimmen.</p>
                <AngabeKarte a={a} />
                {notfallFrage === a.id ? (
                  <div className="mt-3">
                    <p className="text-[15px] font-bold text-kh-dark">Ist das im Notfall wichtig?</p>
                    <p className="text-[14px] font-medium text-kh-dark/80 mt-0.5">Dann steht es bei den Lehrpersonen ganz oben. Bitte besprechen Sie es zusätzlich persönlich mit dem Klassenvorstand.</p>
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
          <p className="text-[14px] font-medium text-kh-dark/75 mb-3">Diese Angaben sind ausgelaufen, Lehrpersonen sehen sie nicht mehr. Ohne Antwort werden sie nach 30 Tagen gelöscht.</p>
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
          {gueltig.length === 0 && <p className="mt-3 text-[14px] font-bold text-kh-dark">Noch keine Angaben zu {vorname}.</p>}
          {gueltig.length > 0 && (
            <div className="flex flex-col gap-2 mt-4">
              {gueltig.map(a => (
                <div key={a.id}>
                  <AngabeKarte a={a} fuss={laeuftBaldAb(a, heute) ? 'läuft bald aus' : undefined} rechts={
                      <button disabled={isPreview} onClick={() => setFormular({ vorhanden: a })} aria-label={`${artInfo(a.art).titel} ändern, verlängern oder löschen`} className="w-11 h-11 -mr-1.5 flex-shrink-0 rounded-full flex items-center justify-center text-kh-leise hover:text-kh-teal disabled:opacity-40">
                        <span className="msym text-[20px]" aria-hidden="true">edit</span>
                      </button>
                  } />
                  {fehlerZeile(a.id)}
                </div>
              ))}
            </div>
          )}
          <button disabled={isPreview} onClick={() => setFormular({})} className="mt-4 w-full sm:w-auto sm:px-6 min-h-[48px] rounded-full gradient-teal text-white text-[15px] font-bold flex items-center justify-center gap-1.5 tap disabled:opacity-50">
            <span className="msym text-[20px]" aria-hidden="true">add</span>Angabe machen
          </button>
          <Sichtbar lehrer={lehrer} klasse={klasse} />
          {eingewilligt && (
            <div className="mt-2 text-[13px] font-medium text-kh-leise">
              Gesundheitsangaben: Einwilligung vom {tag(einwilligung!.answered_at)}.{' '}
              <button disabled={isPreview || laedt === 'einwilligung'} onClick={zieheZurueck} className="font-bold text-kh-teal-tief underline underline-offset-2 py-2 disabled:opacity-50">Zurückziehen</button>
              {fehlerZeile('einwilligung')}
            </div>
          )}
        </div>
      </AnimateIn>

      </div>

      {/* Erlaubnisse */}
      <AnimateIn delay={60} className="min-w-0">
        <div id="erlaubnisse" className="scroll-mt-20" />
        <AbschnittsBadge titel="Erlaubnisse" icon="photo_camera" />
        <div className="kh-card p-4 sm:p-5">
          <p className="text-[14px] font-medium leading-relaxed text-kh-dark/80">{FOTO_RAHMEN}</p>
          <h3 className="text-[15px] font-extrabold text-kh-dark mt-4">Wo darf {vorname} zu sehen sein?</h3>
          <p className="text-[14px] font-medium leading-relaxed text-kh-dark/80 mt-0.5">
            Gilt bis zum Ende des Schuljahres und ist jederzeit änderbar. Ein Nein hat keine Nachteile.
          </p>
              <div className="divide-y divide-kh-border/70 mt-2">
                {FRAGEN.map(f => {
                  const eigene = eigeneAntwort(erlaubnisse, kind.id, f, elternId, heute)
                  const wert = getippt[f.key] ?? eigene?.antwort
                  // Auch das Ja des anderen Elternteils: dann kann es schon Bilder geben.
                  const zurueckgezogen = wert === false && erlaubnisse.some(z => z.frage === f.key && z.antwort && (!eigene || eigene.antwort || z.answered_at < eigene.answered_at))
                  const gesamt = stand(erlaubnisse, kind.id, f, heute)
                  const andere = wert === true && gesamt === 'nein' && eigene?.antwort === true
                  const frueher = wert === undefined
                    ? [...erlaubnisse].reverse().find(z => z.frage === f.key && z.fassung === f.fassung && z.answered_by === elternId && z.valid_until < heute)
                    : undefined
                  return (
                    // Symbol in eigener Spalte, alles andere bündig. Am Handy steht
                    // der Text unter Titel und Schalter, damit er die Breite hat.
                    <div key={f.key} className="py-4 grid grid-cols-[20px_1fr_auto] gap-x-2.5 gap-y-1 items-center">
                      <span className="msym text-[20px] text-kh-teal" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{f.icon}</span>
                      <p id={`f-${f.key}`} className="min-w-0 text-[15px] font-bold leading-snug text-kh-dark">{f.kurz}</p>
                        <div role="group" aria-labelledby={`f-${f.key}`} className="seg seg-gruen flex flex-shrink-0 sm:row-span-2 sm:ml-2">
                          {([true, false] as const).map(w => (
                            <button key={String(w)} disabled={isPreview} aria-pressed={wert === w} onClick={() => { if (wert !== w) antworte(f, w) }}
                              className={`min-w-[52px] min-h-[44px] text-[14px] font-bold tap-sm ${wert === w ? 'seg-an !bg-none !bg-kh-teal-tief' : '!text-kh-dark'}`}>
                              {w ? 'Ja' : 'Nein'}
                            </button>
                          ))}
                        </div>
                      <div className="col-start-2 col-end-4 sm:col-end-3 min-w-0">
                      <p className="text-[14px] font-medium leading-snug text-kh-dark/80">{f.text}</p>
                      <p className="text-[13px] font-medium text-kh-leise mt-1.5">
                        {wert === undefined
                          ? gesamt !== 'offen' ? `Gilt als ${gesamt === 'ja' ? 'Ja' : 'Nein'}: Ein anderes Elternteil hat geantwortet.`
                          : frueher ? `Offen. Letztes Mal: ${frueher.antwort ? 'Ja' : 'Nein'}` : 'Offen, zählt als Nein'
                          : f.key in getippt && eigene?.antwort !== wert ? 'Wird gespeichert…' : eigene ? `Seit ${tag(eigene.answered_at)}` : ''}
                      </p>
                      {zurueckgezogen && <p className="text-[13px] font-medium text-kh-dark/75 mt-0.5">Gilt ab jetzt als Nein. Digitale Bilder werden entfernt. Was schon gedruckt ist, lässt sich nicht zurückholen.</p>}
                      {andere && <p className="text-[13px] font-semibold text-[#8A5E14] mt-0.5">Gilt derzeit als Nein: Ein anderes Elternteil hat Nein gewählt.</p>}
                      {fehlerZeile(f.key)}
                      </div>
                    </div>
                  )
                })}
              </div>
          <div aria-live="polite">
            {allesBeantwortet && (
              <p className="flex items-center gap-2 rounded-xl bg-kh-green-light text-[#1D6E4C] px-3.5 py-3 mt-1 text-[14px] font-bold">
                <span className="msym text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">check_circle</span>Alles beantwortet, danke!
              </p>
            )}
          </div>
          <p className="text-[13px] font-medium leading-relaxed text-kh-leise mt-3">Soll ein bestimmtes Bild nicht verwendet werden, schreiben Sie es bitte ins Mitteilungsheft.</p>
        </div>
      </AnimateIn>
      </div>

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
    <details className="mt-3 text-[13px] font-medium text-kh-leise group">
      <summary className="min-h-[44px] flex items-center gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="msym text-[18px]" aria-hidden="true">visibility</span>
        <span className="flex-1">Sichtbar für {lehrer.length === 1 ? 'die Lehrperson' : `die ${lehrer.length || ''} Lehrpersonen`} der {klasse}. Kinder und Eltern anderer Kinder sehen nichts.</span>
        <span className="msym text-[18px] transition-[rotate] group-open:rotate-180" aria-hidden="true">expand_more</span>
      </summary>
      <p className="pl-[26px] pb-1 text-kh-dark/80 leading-relaxed">{lehrer.join(', ')}</p>
    </details>
  )
}
