'use client'

import { useRef, useState } from 'react'
import Blatt from './Blatt'
import AngabeKarte from './AngabeKarte'
import DatePicker from '@/components/ui/DatePicker'
import { Hinweis } from '@/components/ui/Abschnitt'
import { ARTEN, EINWILLIGUNG_DETAIL, EINWILLIGUNG_SATZ, TEXT_MAX, artInfo, brauchtEinwilligung, hatBeispiel, plusTage, schuljahrEnde, tippeBeispiel, type Angabe, type Art } from '@/lib/gutZuWissen'
import { loescheAngabe, schlageAngabeVor, speichereAngabe } from '@/app/actions/gutZuWissen'

type Kind = { id: string; full_name: string }

const FELD = 'w-full border border-kh-border rounded-xl px-4 py-3 text-base font-medium text-kh-dark placeholder:text-[#8C9997] outline-none focus:border-kh-teal transition-colors'

/**
 * Eine Angabe schreiben. Zwei Fassungen desselben Formulars:
 *  · Eltern: neu, ändern, verlängern oder einen Vorschlag annehmen.
 *  · Lehrpersonen: der Familie etwas vorschlagen (gilt erst nach ihrem Ja).
 */
export default function AngabeDialog({ rolle, kinder, heute, vorhanden, eingewilligt = false, vorlage, onClose, onFertig }: {
  rolle: 'parent' | 'teacher'
  /** Eltern: genau das aktive Kind. Lehrpersonen: Kinder dieser Familie. */
  kinder: Kind[]
  heute: string
  vorhanden?: Angabe
  /** Hat dieses Elternteil der Speicherung schon zugestimmt? */
  eingewilligt?: boolean
  /** Lehrperson: Nachricht, aus der der Vorschlag entsteht. */
  vorlage?: { messageId: string; text: string }
  onClose: () => void
  onFertig: () => void
}) {
  const ende = schuljahrEnde(heute)
  const eltern = rolle === 'parent'
  const [kindId, setKindId] = useState(vorhanden?.student_id ?? kinder[0]?.id ?? '')
  const [art, setArt] = useState<Art | null>(vorhanden?.art ?? null)
  const [body, setBody] = useState(vorhanden?.body ?? '')
  const [zusatz, setZusatz] = useState(vorhanden?.zusatz ?? '')
  const [notfall, setNotfall] = useState(vorhanden?.notfall ?? false)
  const [bis, setBis] = useState<string | null>(vorhanden && vorhanden.valid_until >= heute ? vorhanden.valid_until : null)
  const [ja, setJa] = useState(false)
  const startText = useRef(body)
  // Kalender nur auf Wunsch: „getippt“ klappt ihn gleich auf.
  const [eigenesDatum, setEigenesDatum] = useState<'nein' | 'vorhanden' | 'getippt'>(
    bis && ![plusTage(heute, 7), plusTage(heute, 30), ende].includes(bis) ? 'vorhanden' : 'nein')
  const [versucht, setVersucht] = useState(false)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const datumRef = useRef<HTMLDivElement>(null)
  const jaRef = useRef<HTMLInputElement>(null)
  const [loeschFrage, setLoeschFrage] = useState(false)
  const [laedt, setLaedt] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)

  const kind = kinder.find(k => k.id === kindId) ?? kinder[0]
  const vorname = kind?.full_name.split(' ')[0] ?? ''

  function waehleArt(a: Art) {
    setArt(a)
    setVersucht(false)
    if (!bis) setEigenesDatum('nein')
    if (!artInfo(a).datumPflicht && !bis) setBis(ende)
    // Turnbefreiungen enden fast nie erst im Sommer: bewusst wählen lassen.
    if (artInfo(a).datumPflicht && bis === ende) setBis(null)
  }

  // ── Schritt 1: Kacheln ──
  if (!art) {
    return (
      <Blatt titel={eltern ? 'Was sollen wir wissen?' : 'Für „Gut zu wissen“ vorschlagen'} untertitel={eltern ? `Angabe zu ${vorname}` : 'Worum geht es?'} icon="lightbulb" onClose={onClose}>
        <div className="grid grid-cols-2 gap-2">
          {ARTEN.map(a => (
            <button
              key={a.art}
              onClick={() => waehleArt(a.art)}
              className="flex flex-col items-start gap-2 min-h-[92px] rounded-2xl bg-[#FAF8F3] ring-1 ring-inset ring-[#7C8A89]/20 p-3 text-left hover:ring-kh-teal/50 transition-shadow tap"
            >
              <span className="msym text-[24px]" style={{ color: a.farbe, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">{a.icon}</span>
              <span className="text-[14px] font-bold leading-tight text-kh-dark [hyphens:auto]" lang="de">{a.titel}</span>
            </button>
          ))}
        </div>
      </Blatt>
    )
  }

  // ── Schritt 2: Satz, Gültigkeit, Vorschau ──
  const info = artInfo(art)
  const fragtEinwilligung = eltern && brauchtEinwilligung(art) && !eingewilligt
  const datumOk = !!bis && bis >= heute && bis <= ende
  // Speichern bleibt immer antippbar. Fehlt etwas, springt das Formular hin und
  // sagt es dort, statt schon vor der ersten Eingabe zu mahnen.
  const fehltText = !body.trim() ? 'Bitte kurz beschreiben, worum es geht.' : null
  const fehltDatum = !bis ? 'Bitte wählen, bis wann das gilt.' : !datumOk ? 'Angaben gelten längstens bis zum Ende des Schuljahres (31. August).' : null
  const fehltJa = fragtEinwilligung && !ja ? 'Ohne Ihre Zustimmung dürfen wir das nicht speichern.' : null
  const chips: { label: string; wert: string }[] = [
    { label: '1 Woche', wert: plusTage(heute, 7) },
    { label: '1 Monat', wert: plusTage(heute, 30) },
    { label: 'Ganzes Schuljahr', wert: ende },
  ].filter(c => c.wert <= ende)

  async function speichern() {
    if (laedt || !art || !kind) return
    const ziel = fehltText ? textRef : fehltDatum ? datumRef : fehltJa ? jaRef : null
    if (ziel || !bis) {
      setVersucht(true)
      ziel?.current?.scrollIntoView({ block: 'center' })
      ziel?.current?.focus({ preventScroll: true })
      return
    }
    setLaedt(true)
    setFehler(null)
    const eingabe = { studentId: kind.id, art, body: body.trim(), zusatz: info.zusatz ? zusatz.trim() || null : null, notfall: info.notfall && notfall, bis }
    const r = await (eltern
      ? speichereAngabe(vorhanden?.id ?? null, eingabe, fragtEinwilligung)
      : schlageAngabeVor(eingabe, vorlage?.messageId ?? null)
    ).catch(() => ({ error: 'Keine Verbindung. Bitte nochmal versuchen.' }))
    if (r.error) { setFehler(r.error); setLaedt(false); return }
    onFertig()
  }

  async function loeschen() {
    if (!vorhanden) return
    setLaedt(true)
    setFehler(null)
    const r = await loescheAngabe(vorhanden.id).catch(() => ({ error: 'Keine Verbindung. Bitte nochmal versuchen.' }))
    if (r.error) { setFehler(r.error); setLaedt(false); return }
    onFertig()
  }

  return (
    <Blatt titel={info.titel} untertitel={eltern ? `Angabe zu ${vorname}` : 'Vorschlag an die Familie'} icon={info.icon} farbe={info.farbe} onClose={onClose} geaendert={body !== startText.current}
      onZurueck={vorhanden ? undefined : () => setArt(null)}
      fuss={
        <>
          {fehler && <p role="alert" className="text-[14px] font-semibold text-[#B23F30] mb-2">{fehler}</p>}
          <button onClick={speichern} disabled={laedt} className="w-full min-h-[48px] rounded-full gradient-teal text-white text-[15px] font-bold disabled:opacity-50 tap">
            {laedt ? 'Wird gespeichert…' : !eltern ? 'An die Familie senden' : vorhanden?.status === 'vorschlag' ? 'Zustimmen und speichern' : 'Speichern'}
          </button>
        </>
      }>
      <div className="flex flex-col gap-4">
        {!eltern && kinder.length > 1 && (
          <div>
            <p className="text-[14px] font-bold text-kh-dark mb-1.5">Für welches Kind?</p>
            <div className="flex flex-wrap gap-2">
              {kinder.map(k => <Chip key={k.id} an={k.id === kindId} onClick={() => setKindId(k.id)}>{k.full_name.split(' ')[0]}</Chip>)}
            </div>
          </div>
        )}

        {vorlage && (
          <div>
            <p className="text-[14px] font-bold text-kh-dark mb-1.5">Die Nachricht</p>
            <p className="max-h-[120px] overflow-y-auto rounded-xl bg-[#FAF8F3] ring-1 ring-inset ring-[#7C8A89]/20 px-3.5 py-2.5 text-[14px] font-medium leading-relaxed text-kh-dark/80 whitespace-pre-line [overflow-wrap:anywhere]">{vorlage.text}</p>
          </div>
        )}

        <div>
          <label htmlFor="gzw-body" className="block text-[14px] font-bold text-kh-dark mb-1.5">{eltern ? info.frage : `Text${info.davor ? ` nach „${info.davor}:“` : ''}`}</label>
          {info.beispiele.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">
              {info.beispiele.map(b => <Chip key={b} an={hatBeispiel(body, b)} onClick={() => setBody(t => tippeBeispiel(t, b))}>{b}</Chip>)}
            </div>
          )}
          <textarea ref={textRef} id="gzw-body" aria-invalid={versucht && !!fehltText} aria-describedby="gzw-body-fehlt" value={body} onChange={e => setBody(e.target.value)} maxLength={TEXT_MAX} rows={2} placeholder={info.beispiele.length ? 'Oder in eigenen Worten' : info.platzhalter} className={`${FELD} resize-none ${versucht && fehltText ? '!border-[#B23F30]' : ''}`} />
          <Fehlt id="gzw-body-fehlt">{versucht && fehltText}</Fehlt>
          {!eltern && <p className="text-[13px] font-medium text-kh-leise mt-1">Bitte kurz fassen: nur, was in vier Wochen noch wichtig ist.</p>}
        </div>

        {info.zusatz && (
          <div>
            <label htmlFor="gzw-zusatz" className="block text-[14px] font-bold text-kh-dark mb-1.5">{info.zusatz.frage} <span className="font-medium text-kh-leise">(freiwillig)</span></label>
            <input id="gzw-zusatz" value={zusatz} onChange={e => setZusatz(e.target.value)} maxLength={TEXT_MAX} placeholder={info.zusatz.platzhalter} className={FELD} />
          </div>
        )}

        {eltern && info.notfall && (
          <div>
            <button type="button" role="switch" aria-checked={notfall} onClick={() => setNotfall(v => !v)} className="w-full min-h-[44px] flex items-center gap-3 text-left">
              <span className="flex-1 text-[14px] font-bold text-kh-dark">Im Notfall wichtig</span>
              <span className={`w-12 h-7 rounded-full p-0.5 transition-colors flex-shrink-0 ${notfall ? 'bg-[#C95040]' : 'bg-[#CFCABD]'}`}>
                <span className={`block w-6 h-6 rounded-full bg-white shadow transition-[translate] ${notfall ? 'translate-x-5' : ''}`} />
              </span>
            </button>
            <p className="text-[13px] font-medium text-kh-leise -mt-0.5">Steht dann bei den Lehrpersonen ganz oben.</p>
            {notfall && <Hinweis ton="achtung" className="mt-1.5">Bitte besprechen Sie das zusätzlich persönlich mit dem Klassenvorstand. Die App ersetzt kein Gespräch.</Hinweis>}
          </div>
        )}

        {info.hinweis && <Hinweis>{info.hinweis}</Hinweis>}

        <div ref={datumRef} tabIndex={-1} role="group" aria-labelledby="gzw-bis" aria-describedby="gzw-bis-fehlt" className="outline-none">
          <p id="gzw-bis" className="text-[14px] font-bold text-kh-dark mb-1.5">Gilt bis</p>
          <div className="flex flex-wrap gap-2">
            {chips.map(c => <Chip key={c.label} an={eigenesDatum === 'nein' && bis === c.wert} onClick={() => { setEigenesDatum('nein'); setBis(c.wert) }}>{c.label}</Chip>)}
            <Chip an={eigenesDatum !== 'nein'} onClick={() => { if (eigenesDatum === 'nein') { setEigenesDatum('getippt'); setBis(null) } }}>Anderes Datum</Chip>
          </div>
          {eigenesDatum !== 'nein' && (
            <div className="mt-2"><DatePicker value={bis ?? ''} min={heute} onChange={setBis} sofortOffen={eigenesDatum === 'getippt'} /></div>
          )}
          <Fehlt id="gzw-bis-fehlt">{(versucht || !!bis) && fehltDatum}</Fehlt>
        </div>

        {body.trim() && bis && (
          <div>
            <p className="text-[14px] font-bold text-kh-dark mb-1.5">{eltern ? 'So sehen es die Lehrpersonen' : 'So sieht es nach der Zustimmung aus'}</p>
            <AngabeKarte a={{ art, body: body.trim(), zusatz: info.zusatz ? zusatz.trim() || null : null, notfall: info.notfall && notfall, valid_until: bis }} fuss="von der Familie" />
          </div>
        )}

        {fragtEinwilligung && (
          <div>
          <label className={`flex items-start gap-3 rounded-xl bg-kh-teal-light/60 p-3 cursor-pointer ${versucht && fehltJa ? 'ring-1 ring-inset ring-[#B23F30]' : ''}`}>
            <input ref={jaRef} type="checkbox" aria-invalid={versucht && !!fehltJa} aria-describedby="gzw-ja-detail gzw-ja-fehlt" checked={ja} onChange={e => setJa(e.target.checked)} className="w-6 h-6 mt-0.5 flex-shrink-0 accent-[#0F8A82]" />
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold leading-snug text-kh-dark">{EINWILLIGUNG_SATZ}</span>
              <span id="gzw-ja-detail" className="block text-[13px] font-medium leading-snug text-kh-leise mt-1">{EINWILLIGUNG_DETAIL}</span>
            </span>
          </label>
          <Fehlt id="gzw-ja-fehlt">{versucht && fehltJa}</Fehlt>
          </div>
        )}

        {eltern && vorhanden?.status === 'aktiv' && (loeschFrage ? (
          <div ref={el => { el?.scrollIntoView({ block: 'nearest' }) }} className="rounded-xl bg-kh-red-light p-3.5" role="alert">
            <p className="text-[14px] font-bold text-kh-dark">Angabe wirklich löschen?</p>
            <p className="text-[14px] font-medium text-kh-dark/80 mt-0.5">Sie ist dann sofort und endgültig weg, auch für die Lehrpersonen.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button onClick={loeschen} disabled={laedt} className="min-h-[44px] px-4 rounded-full bg-[#B23F30] text-white text-[14px] font-bold disabled:opacity-50 tap-sm">Endgültig löschen</button>
              <button onClick={() => setLoeschFrage(false)} disabled={laedt} className="min-h-[44px] px-4 rounded-full bg-white text-kh-dark ring-1 ring-inset ring-kh-border text-[14px] font-bold tap-sm">Behalten</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setLoeschFrage(true)} disabled={laedt} className="self-center -mt-1 min-h-[44px] px-4 flex items-center gap-1.5 text-[14px] font-bold text-[#B23F30]">
            <span className="msym text-[20px]" aria-hidden="true">delete</span>Angabe löschen
          </button>
        ))}
        {!eltern && <p className="text-[13px] font-medium text-kh-leise text-center">Bis die Familie zustimmt, sehen nur du und die Familie den Vorschlag.</p>}
      </div>
    </Blatt>
  )
}

/** Was fehlt, steht direkt am Feld. */
function Fehlt({ id, children }: { id: string; children: React.ReactNode }) {
  return <div id={id} aria-live="polite">{children && <p className="flex items-center gap-1.5 text-[14px] font-semibold text-[#B23F30] mt-1.5"><span className="msym text-[18px]" aria-hidden="true">error</span>{children}</p>}</div>
}

function Chip({ an, onClick, children }: { an: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={an} onClick={onClick}
      className={`min-h-[44px] px-3.5 rounded-full text-[14px] font-bold transition-colors tap-sm ${an ? 'bg-kh-teal-tief text-white' : 'bg-white text-kh-dark ring-1 ring-inset ring-kh-border hover:ring-kh-teal/50'}`}>
      {children}
    </button>
  )
}
