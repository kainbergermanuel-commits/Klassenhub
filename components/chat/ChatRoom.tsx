'use client'

/**
 * Klassenchat (Plan: docs/plan-klassenchat.md, Regeln: lib/chat.ts,
 * Rechte: supabase/feature-klassenchat.sql).
 *
 * Schreiben, Reagieren und Ausblenden gehen direkt an die Datenbank: Was
 * erlaubt ist, entscheidet dort die RLS. Die Oberfläche blendet Knöpfe nur
 * aus, damit niemand gegen eine Wand läuft.
 *
 * Handy zuerst: Auf schmalen Bildschirmen ist der Chat Vollbild und folgt
 * der sichtbaren Fläche (visualViewport), damit die iOS-Tastatur weder das
 * Eingabefeld noch die letzte Nachricht verdeckt.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import Avatar from '@/components/ui/Avatar'
import { useAutoGrow } from '@/components/mitteilungsheft/useAutoGrow'
import EmojiPicker from '@/components/chat/EmojiPicker'
import {
  CHAT_MAX_ZEICHEN, CHAT_REAKTIONEN, CHAT_SEITE, chatOffen, chatOeffnetWieder, namensFarben, chatName,
  gehoertZusammen, chatTag, chatTagTitel, chatUhrzeit,
  istChatTag, chatMinute, chatSchlussMinute, chatStunde, valaMorgen, valaAbend, chatTagZuEnde, zeitenAus,
  type ChatNachricht, type ChatMitglied, type ChatHue, type ChatEinstellungen,
  type ChatReaktionZeile, type ChatHilfreich, type ChatMeldung,
} from '@/lib/chat'

interface Props {
  classId: string
  userId: string
  istLehrperson: boolean
  tabelleFehlt: boolean
  einstellungen: ChatEinstellungen
  mitglieder: ChatMitglied[]
  startNachrichten: ChatNachricht[]
  mehrVorhanden: boolean
  startReaktionen: ChatReaktionZeile[]
  startHilfreich: ChatHilfreich[]
  startAusgeblendet: string[]
  startStumm: { user_id: string; until: string }[]
  startMeldungen: ChatMeldung[]
  hueAuswahl: ChatHue[]
  hueKarten: Record<string, ChatHue>
  zuletztGelesen: string | null
}

type Blatt = null | { art: 'aktionen'; id: string } | { art: 'hue' } | { art: 'aufsicht' } | { art: 'regeln' } | { art: 'einstellungen' }

const sortiert = (liste: ChatNachricht[]) => [...liste].sort((a, b) => a.created_at.localeCompare(b.created_at))

/** Ende des heutigen Tages (Gerätezeit) als ISO, für „heute stumm“. */
function heuteAbend(): string {
  const d = new Date()
  d.setHours(23, 59, 0, 0)
  return d.toISOString()
}

export default function ChatRoom(props: Props) {
  const { classId, userId, istLehrperson } = props
  const db = useMemo(() => createClient() as unknown as SupabaseClient, [])

  const [nachrichten, setNachrichten] = useState<ChatNachricht[]>(props.startNachrichten)
  const [mehrVorhanden, setMehrVorhanden] = useState(props.mehrVorhanden)
  const [reaktionen, setReaktionen] = useState<ChatReaktionZeile[]>(props.startReaktionen)
  const [hilfreich, setHilfreich] = useState<ChatHilfreich[]>(props.startHilfreich)
  const [ausgeblendet, setAusgeblendet] = useState<Set<string>>(new Set(props.startAusgeblendet))
  const [einstellungen, setEinstellungen] = useState(props.einstellungen)
  const [stumm, setStumm] = useState(props.startStumm)
  const [meldungen, setMeldungen] = useState(props.startMeldungen)
  const [hueKarten, setHueKarten] = useState(props.hueKarten)

  const [text, setText] = useState('')
  const [antwortAuf, setAntwortAuf] = useState<string | null>(null)
  const [hueId, setHueId] = useState<string | null>(null)
  const [blatt, setBlatt] = useState<Blatt>(null)
  const [hinweis, setHinweis] = useState<string | null>(null)
  const [emojisOffen, setEmojisOffen] = useState(false)
  const [sendet, setSendet] = useState(false)
  const [jetzt, setJetzt] = useState(() => new Date())
  const [neuUnten, setNeuUnten] = useState(0)
  const [leuchtet, setLeuchtet] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  // Die Eingabe schwebt ÜBER dem Verlauf (Nachrichten gleiten glasig
  // dahinter durch). Ihre Höhe wechselt (Antwort-Vorschau, Emojis, mehrere
  // Zeilen), deshalb gemessen statt geschätzt: so viel Platz bleibt unten frei.
  const fussRef = useRef<HTMLElement>(null)
  const [fussHoehe, setFussHoehe] = useState(88)
  useEffect(() => {
    const el = fussRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setFussHoehe(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const amEndeRef = useRef(true)
  const eingabeRef = useAutoGrow(text)
  // „Neu“-Linie: vor der ersten fremden Nachricht seit dem letzten Besuch.
  // Einmal beim Öffnen bestimmt, damit sie beim Lesen nicht wandert.
  const [ersteNeue] = useState<string | null>(() => {
    if (!props.zuletztGelesen) return null
    return props.startNachrichten.find(n => n.author_id !== props.userId && n.created_at > props.zuletztGelesen!)?.id ?? null
  })

  const mitgliedVon = useMemo(() => Object.fromEntries(props.mitglieder.map(m => [m.id, m])), [props.mitglieder])
  const farben = useMemo(() => namensFarben(props.mitglieder.filter(m => !m.istLehrperson)), [props.mitglieder])
  const nachrichtVon = useMemo(() => Object.fromEntries(nachrichten.map(n => [n.id, n])), [nachrichten])

  // ── Uhr: Öffnungszeiten und Stummschaltung laufen live ab ──────────────
  useEffect(() => {
    const t = setInterval(() => setJetzt(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])

  // Testmodus (nur 1t): Öffnungszeiten aufgehoben, die Datenbank weiß das auch.
  const zeiten = zeitenAus(einstellungen)
  const offen = chatOffen(jetzt, zeiten) || !!einstellungen.test_ignore_hours
  const binStumm = stumm.some(s => s.user_id === userId && new Date(s.until) > jetzt)
  const sperre: null | 'aus' | 'pause' | 'nacht' | 'stumm' =
    !einstellungen.enabled ? 'aus'
    : istLehrperson ? null
    : einstellungen.paused ? 'pause'
    : !offen ? 'nacht'
    : binStumm ? 'stumm'
    : null

  // ── Vollbild am Handy: Höhe folgt der sichtbaren Fläche ────────────────
  const [hoehe, setHoehe] = useState<number | null>(null)
  const [oben, setOben] = useState(0)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const vv = window.visualViewport
    const anpassen = () => {
      if (!mq.matches) { setHoehe(null); setOben(0); return }
      // iOS meldet nach dem Aufwachen aus dem Hintergrund manchmal eine
      // veraltete oder leere Höhe. Nie größer als das Fenster, nie 0: sonst
      // ragt der Chat über den Bildschirm hinaus und lässt sich nicht scrollen.
      const h = vv && vv.height > 0 ? Math.min(vv.height, window.innerHeight) : window.innerHeight
      setHoehe(h)
      setOben(vv ? Math.max(0, vv.offsetTop) : 0)
    }
    // Nach dem Zurückkehren in die App kommt nicht immer ein resize-Ereignis:
    // dann selbst nachmessen (sofort und nach dem ersten Bild).
    const neuMessen = () => { if (document.visibilityState === 'visible') { anpassen(); requestAnimationFrame(anpassen) } }
    anpassen()
    // Die Seite dahinter darf nicht mitscrollen: sonst blendet Safari beim
    // Wischen seine Leisten ein und aus, die sichtbare Höhe springt, und der
    // Chat wurde jedes Mal wieder nach unten gezogen (wirkte „festgesteckt“).
    const html = document.documentElement
    const vorherOverflow = html.style.overflow
    if (mq.matches) html.style.overflow = 'hidden'
    vv?.addEventListener('resize', anpassen)
    vv?.addEventListener('scroll', anpassen)
    mq.addEventListener('change', anpassen)
    window.addEventListener('resize', anpassen)
    window.addEventListener('pageshow', neuMessen)
    document.addEventListener('visibilitychange', neuMessen)
    return () => {
      window.removeEventListener('resize', anpassen)
      window.removeEventListener('pageshow', neuMessen)
      document.removeEventListener('visibilitychange', neuMessen)
      html.style.overflow = vorherOverflow
      vv?.removeEventListener('resize', anpassen)
      vv?.removeEventListener('scroll', anpassen)
      mq.removeEventListener('change', anpassen)
    }
  }, [])

  // ── Scrollen ───────────────────────────────────────────────────────────
  const nachUnten = useCallback((sanft = false) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: sanft ? 'smooth' : 'auto' })
    setNeuUnten(0)
  }, [])

  useLayoutEffect(() => { nachUnten() }, [nachUnten])
  // Nur wenn die Tastatur aufgeht (Eingabefeld hat den Fokus und die
  // sichtbare Fläche wird kleiner) die letzte Nachricht sichtbar halten.
  // NICHT bei jeder Höhenänderung: Safari ändert sie auch beim Wischen
  // (Leisten), und dann kam man vom unteren Ende nie weg.
  const letzteHoehe = useRef<number | null>(null)
  useEffect(() => {
    const vorher = letzteHoehe.current
    letzteHoehe.current = hoehe
    if (hoehe === null || vorher === null || hoehe >= vorher) return
    if (document.activeElement === eingabeRef.current && amEndeRef.current) nachUnten()
  }, [hoehe, nachUnten, eingabeRef])
  // Eingabeleiste wird höher (Antwort-Vorschau, Emojis, mehrere Zeilen).
  useEffect(() => { if (amEndeRef.current) nachUnten() }, [fussHoehe, nachUnten])

  const beimScrollen = () => {
    const el = scrollRef.current
    if (!el) return
    amEndeRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (amEndeRef.current && neuUnten > 0) setNeuUnten(0)
  }

  // ── Gelesen markieren ──────────────────────────────────────────────────
  const markiereGelesen = useCallback(() => {
    if (props.tabelleFehlt) return
    db.from('class_chat_reads').upsert({ user_id: userId, class_id: classId, last_read_at: new Date().toISOString() }).then(() => {})
  }, [db, userId, classId, props.tabelleFehlt])
  useEffect(() => { markiereGelesen() }, [markiereGelesen])

  // ── Nachricht hinzufügen (eigene oder per Realtime), ohne Doppelte ──────
  const fuegeHinzu = useCallback((n: ChatNachricht) => {
    setNachrichten(alt => alt.some(x => x.id === n.id) ? alt : sortiert([...alt, n]))
    if (n.author_id === userId || amEndeRef.current) {
      requestAnimationFrame(() => nachUnten(true))
    } else {
      setNeuUnten(z => z + 1)
    }
  }, [userId, nachUnten])

  // Verweist eine neue Nachricht auf eine HÜ, die hier noch fehlt, wird sie
  // einmal nachgeladen (bekannte ids merkt sich der Ref, nicht der State).
  const bekannteHue = useRef(new Set(Object.keys(props.hueKarten)))
  const ladeHue = useCallback(async (id: string | null) => {
    if (!id || bekannteHue.current.has(id)) return
    bekannteHue.current.add(id)
    const { data } = await db.from('homework').select('id,title,subject,subject_short,subject_color,due_date').eq('id', id).maybeSingle()
    if (data) setHueKarten(a => ({ ...a, [id]: data as ChatHue }))
  }, [db])

  // ── Realtime ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (props.tabelleFehlt) return
    const filter = `class_id=eq.${classId}`
    const kanal = db.channel(`klassenchat-${classId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'class_chat_messages', filter }, ({ new: n }) => {
        fuegeHinzu(n as ChatNachricht)
        ladeHue((n as ChatNachricht).homework_id)
        if (document.visibilityState === 'visible') markiereGelesen()
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'class_chat_hidden', filter }, ({ new: h }) => {
        const id = (h as { message_id: string }).message_id
        if (istLehrperson) setAusgeblendet(s => new Set(s).add(id))
        else setNachrichten(alt => alt.filter(n => n.id !== id))
      })
      // DELETE-Meldungen lassen sich nicht nach Klasse filtern; sie tragen
      // nur den Schlüssel. Unbekannte ids werden einfach ignoriert.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'class_chat_hidden' }, async ({ old: h }) => {
        const id = (h as { message_id?: string }).message_id
        if (!id) return
        if (istLehrperson) {
          setAusgeblendet(s => { const k = new Set(s); k.delete(id); return k })
        } else {
          const { data } = await db.from('class_chat_messages').select('*').eq('id', id).eq('class_id', classId).maybeSingle()
          if (data) setNachrichten(alt => alt.some(x => x.id === id) ? alt : sortiert([...alt, data as ChatNachricht]))
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'class_chat_reactions', filter }, ({ eventType, new: r }) => {
        if (eventType === 'DELETE') return
        const z = r as ChatReaktionZeile
        setReaktionen(alt => [...alt.filter(x => !(x.message_id === z.message_id && x.user_id === z.user_id)), z])
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'class_chat_reactions' }, ({ old: r }) => {
        const z = r as Partial<ChatReaktionZeile>
        setReaktionen(alt => alt.filter(x => !(x.message_id === z.message_id && x.user_id === z.user_id)))
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'class_chat_helpful', filter }, ({ new: h }) => {
        const z = h as ChatHilfreich
        setHilfreich(alt => alt.some(x => x.message_id === z.message_id && x.marked_by === z.marked_by) ? alt : [...alt, z])
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'class_chat_helpful' }, ({ old: h }) => {
        const z = h as Partial<ChatHilfreich>
        setHilfreich(alt => alt.filter(x => !(x.message_id === z.message_id && x.marked_by === z.marked_by)))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'class_chat_settings', filter }, ({ new: s }) => {
        const z = s as ChatEinstellungen
        setEinstellungen(e => ({ ...e, ...z }))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'class_chat_mutes', filter }, ({ eventType, new: m }) => {
        if (eventType === 'DELETE') return
        const z = m as { user_id: string; until: string }
        setStumm(alt => [...alt.filter(x => x.user_id !== z.user_id), { user_id: z.user_id, until: z.until }])
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'class_chat_mutes' }, ({ old: m }) => {
        const z = m as { user_id?: string; class_id?: string }
        if (z.class_id && z.class_id !== classId) return
        setStumm(alt => alt.filter(x => x.user_id !== z.user_id))
      })
      .subscribe()

    // Zurück in die App (Handy war gesperrt): Lücke nachladen.
    const sichtbar = async () => {
      if (document.visibilityState !== 'visible') return
      setJetzt(new Date())
      const { data } = await db.from('class_chat_messages').select('*').eq('class_id', classId)
        .order('created_at', { ascending: false }).limit(CHAT_SEITE)
      if (!data) return
      const frisch = data as ChatNachricht[]
      const ids = new Set(frisch.map(n => n.id))
      const ab = frisch.length ? frisch[frisch.length - 1].created_at : null
      setNachrichten(alt => {
        // Kinder: was die Lehrperson in der Zwischenzeit ausgeblendet hat,
        // fehlt in der frischen Liste und muss auch hier verschwinden (das
        // Realtime-Signal dazu ging verloren, während das Handy schlief).
        const behalten = istLehrperson || !ab ? alt : alt.filter(n => n.created_at < ab || ids.has(n.id))
        const neu = frisch.filter(n => !behalten.some(x => x.id === n.id))
        return neu.length || behalten.length !== alt.length ? sortiert([...behalten, ...neu]) : alt
      })
      // Reaktionen und „Hat geholfen“ aus der Lücke ebenfalls nachziehen.
      if (ids.size) {
        const liste = [...ids]
        const [{ data: r }, { data: h }] = await Promise.all([
          db.from('class_chat_reactions').select('message_id,user_id,emoji').in('message_id', liste),
          db.from('class_chat_helpful').select('message_id,marked_by').in('message_id', liste),
        ])
        if (r) setReaktionen(alt => [...alt.filter(x => !ids.has(x.message_id)), ...(r as ChatReaktionZeile[])])
        if (h) setHilfreich(alt => [...alt.filter(x => !ids.has(x.message_id)), ...(h as ChatHilfreich[])])
      }
      markiereGelesen()
    }
    document.addEventListener('visibilitychange', sichtbar)
    return () => {
      document.removeEventListener('visibilitychange', sichtbar)
      db.removeChannel(kanal)
    }
  }, [db, classId, istLehrperson, fuegeHinzu, ladeHue, markiereGelesen, props.tabelleFehlt])

  // ── Ältere laden ───────────────────────────────────────────────────────
  const [laedtAeltere, setLaedtAeltere] = useState(false)
  const ladeAeltere = async () => {
    const aelteste = nachrichten[0]
    if (!aelteste || laedtAeltere) return
    setLaedtAeltere(true)
    const el = scrollRef.current
    const vorher = el ? el.scrollHeight - el.scrollTop : 0
    const { data } = await db.from('class_chat_messages').select('*').eq('class_id', classId)
      .lt('created_at', aelteste.created_at).order('created_at', { ascending: false }).limit(CHAT_SEITE)
    const alt = (data ?? []) as ChatNachricht[]
    const ids = alt.map(n => n.id)
    if (ids.length) {
      const [{ data: r }, { data: h }, { data: a }] = await Promise.all([
        db.from('class_chat_reactions').select('message_id,user_id,emoji').in('message_id', ids),
        db.from('class_chat_helpful').select('message_id,marked_by').in('message_id', ids),
        istLehrperson ? db.from('class_chat_hidden').select('message_id').in('message_id', ids) : Promise.resolve({ data: [] }),
      ])
      setReaktionen(x => [...x, ...((r ?? []) as ChatReaktionZeile[])])
      setHilfreich(x => [...x, ...((h ?? []) as ChatHilfreich[])])
      setAusgeblendet(x => { const k = new Set(x); for (const z of (a ?? []) as { message_id: string }[]) k.add(z.message_id); return k })
      alt.forEach(n => ladeHue(n.homework_id))
    }
    setNachrichten(x => sortiert([...alt, ...x]))
    setMehrVorhanden(alt.length === CHAT_SEITE)
    setLaedtAeltere(false)
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - vorher })
  }

  // ── Kurzer Hinweis unten ───────────────────────────────────────────────
  const zeige = (t: string) => {
    setHinweis(t)
    setTimeout(() => setHinweis(h => (h === t ? null : h)), 3500)
  }

  // ── Senden ─────────────────────────────────────────────────────────────
  const senden = async () => {
    const body = text.trim()
    if (!body || sendet || sperre) return
    setSendet(true)
    const { data, error } = await db.from('class_chat_messages')
      .insert({ class_id: classId, author_id: userId, body: body.slice(0, CHAT_MAX_ZEICHEN), reply_to: antwortAuf, homework_id: hueId })
      .select('*').single()
    setSendet(false)
    if (error || !data) {
      zeige('Das hat nicht geklappt. Ist der Chat gerade offen?')
      return
    }
    setText('')
    setEmojisOffen(false)
    setAntwortAuf(null)
    setHueId(null)
    fuegeHinzu(data as ChatNachricht)
    eingabeRef.current?.focus()
  }

  // Emoji an der Cursorstelle einfügen. Fokus bewusst NICHT ins Feld
  // zurück: am Handy ginge sonst bei jedem Emoji die Tastatur auf und
  // schöbe die Auswahl weg.
  const emojiEinfuegen = (emoji: string) => {
    const el = eingabeRef.current
    const von = el?.selectionStart ?? text.length
    const bis = el?.selectionEnd ?? text.length
    const neu = (text.slice(0, von) + emoji + text.slice(bis)).slice(0, CHAT_MAX_ZEICHEN)
    setText(neu)
    requestAnimationFrame(() => {
      if (!el) return
      const pos = Math.min(von + emoji.length, neu.length)
      el.setSelectionRange(pos, pos)
    })
  }

  const tastendruck = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Am Computer sendet Enter, am Handy macht Enter eine neue Zeile
    // (dort gibt es den großen Senden-Knopf).
    const grob = window.matchMedia('(pointer: coarse)').matches
    if (e.key === 'Enter' && !e.shiftKey && !grob) {
      e.preventDefault()
      senden()
    }
  }

  // ── Aktionen auf einer Nachricht ───────────────────────────────────────
  const reagieren = async (messageId: string, emoji: string) => {
    setBlatt(null)
    if (sperre) { zeige('Gerade kannst du nicht reagieren.'); return }
    const meine = reaktionen.find(r => r.message_id === messageId && r.user_id === userId)
    if (meine?.emoji === emoji) {
      setReaktionen(alt => alt.filter(r => r !== meine))
      const { error } = await db.from('class_chat_reactions').delete().eq('message_id', messageId).eq('user_id', userId)
      if (error) setReaktionen(alt => [...alt, meine])
      return
    }
    const neu = { message_id: messageId, user_id: userId, emoji }
    setReaktionen(alt => [...alt.filter(r => !(r.message_id === messageId && r.user_id === userId)), neu])
    const { error } = await db.from('class_chat_reactions').upsert({ ...neu, class_id: classId })
    if (error) {
      setReaktionen(alt => [...alt.filter(r => r !== neu), ...(meine ? [meine] : [])])
      zeige('Die Reaktion hat nicht geklappt.')
    }
  }

  const antworten = (id: string) => {
    setBlatt(null)
    setAntwortAuf(id)
    eingabeRef.current?.focus()
  }

  const darfHilfreich = (n: ChatNachricht) => {
    if (n.author_id === userId || !n.reply_to) return false
    return nachrichtVon[n.reply_to]?.author_id === userId
  }
  const hilfreichUmschalten = async (n: ChatNachricht) => {
    setBlatt(null)
    if (sperre) { zeige('Gerade geht das nicht. Probier es, wenn der Chat offen ist.'); return }
    const schon = hilfreich.some(h => h.message_id === n.id && h.marked_by === userId)
    if (schon) {
      setHilfreich(alt => alt.filter(h => !(h.message_id === n.id && h.marked_by === userId)))
      await db.from('class_chat_helpful').delete().eq('message_id', n.id).eq('marked_by', userId)
      return
    }
    const z = { message_id: n.id, marked_by: userId }
    setHilfreich(alt => [...alt, z])
    const { error } = await db.from('class_chat_helpful').insert({ ...z, class_id: classId })
    if (error) {
      setHilfreich(alt => alt.filter(h => h !== z))
      zeige('Das hat nicht geklappt.')
    } else {
      zeige('Danke gesendet 💚')
    }
  }

  const melden = async (n: ChatNachricht) => {
    setBlatt(null)
    const { error } = await db.from('class_chat_reports').insert({ message_id: n.id, class_id: classId, reported_by: userId })
    // Doppelt melden ist kein Fehler für das Kind: die Meldung liegt schon vor.
    zeige(error && !error.message.includes('duplicate') ? 'Das Melden hat nicht geklappt.' : 'Danke. Deine Lehrperson schaut sich das an.')
  }

  const ausblenden = async (n: ChatNachricht) => {
    setBlatt(null)
    if (ausgeblendet.has(n.id)) {
      setAusgeblendet(s => { const k = new Set(s); k.delete(n.id); return k })
      await db.from('class_chat_hidden').delete().eq('message_id', n.id)
    } else {
      setAusgeblendet(s => new Set(s).add(n.id))
      const { error } = await db.from('class_chat_hidden').insert({ message_id: n.id, class_id: classId, hidden_by: userId })
      if (error) zeige('Ausblenden hat nicht geklappt.')
      // Erledigt auch offene Meldungen zu dieser Nachricht.
      const offeneMeldungen = meldungen.filter(m => m.message_id === n.id)
      if (offeneMeldungen.length) {
        await db.from('class_chat_reports').update({ resolved_at: new Date().toISOString() }).in('id', offeneMeldungen.map(m => m.id))
        setMeldungen(alt => alt.filter(m => m.message_id !== n.id))
      }
    }
  }

  const stummschalten = async (kindId: string) => {
    setBlatt(null)
    const until = heuteAbend()
    setStumm(alt => [...alt.filter(s => s.user_id !== kindId), { user_id: kindId, until }])
    const { error } = await db.from('class_chat_mutes').upsert({ class_id: classId, user_id: kindId, until, muted_by: userId })
    zeige(error ? 'Stummschalten hat nicht geklappt.' : `${chatName(mitgliedVon[kindId]?.name ?? 'Kind', false)} kann heute nur noch lesen.`)
  }
  const stummAufheben = async (kindId: string) => {
    setStumm(alt => alt.filter(s => s.user_id !== kindId))
    await db.from('class_chat_mutes').delete().eq('class_id', classId).eq('user_id', kindId)
  }

  const pauseSetzen = async (paused: boolean, pause_text: string | null) => {
    setEinstellungen(e => ({ ...e, paused, pause_text }))
    const { error } = await db.from('class_chat_settings').update({ paused, pause_text, updated_at: new Date().toISOString() }).eq('class_id', classId)
    if (error) zeige('Das hat nicht geklappt.')
  }

  // Einstellungen der Klasse (nur Lehrperson): sofort übernehmen, bei
  // Fehler zurückdrehen. Die Datenbank prüft Rolle und gültige Zeiten.
  const einstellungAendern = async (teil: Partial<ChatEinstellungen>) => {
    const vorher = einstellungen
    setEinstellungen(e => ({ ...e, ...teil }))
    const { error } = await db.from('class_chat_settings').update({ ...teil, updated_at: new Date().toISOString() }).eq('class_id', classId)
    if (error) {
      setEinstellungen(vorher)
      zeige(error.message.includes('open_') ? 'Für die Zeiten fehlt noch die Datenbank-Erweiterung.' : 'Das hat nicht geklappt.')
    } else {
      zeige('Gespeichert')
    }
  }

  const meldungErledigt = async (id: string) => {
    setMeldungen(alt => alt.filter(m => m.id !== id))
    await db.from('class_chat_reports').update({ resolved_at: new Date().toISOString() }).eq('id', id)
  }

  const springeZu = (id: string) => {
    setBlatt(null)
    const el = document.getElementById(`n-${id}`)
    if (!el) { zeige('Diese Nachricht ist weiter oben. Lade ältere Nachrichten.'); return }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setLeuchtet(id)
    setTimeout(() => setLeuchtet(l => (l === id ? null : l)), 1600)
  }

  // ── Anzeige ────────────────────────────────────────────────────────────
  const online = props.mitglieder.length
  const aktiveStumm = stumm.filter(s => new Date(s.until) > jetzt)
  const aufsichtZahl = meldungen.length

  const nameVon = (id: string | null) => {
    const m = id ? mitgliedVon[id] : undefined
    if (!m) return 'Jemand'
    if (id === userId) return 'Du'
    return chatName(m.name, m.istLehrperson)
  }
  const farbeVon = (id: string | null) => (id && farben[id]) || '#15363F'

  const blattNachricht = blatt?.art === 'aktionen' ? nachrichtVon[blatt.id] : undefined

  return (
    <div
      data-kein-pull
      className="chat-ui chat-nebel isolate flex flex-col max-md:fixed max-md:inset-x-0 max-md:z-[70] md:relative md:h-[calc(100dvh-112px)] md:rounded-[24px] md:overflow-hidden md:shadow-[0_10px_40px_rgba(21,54,63,.12)]"
      style={hoehe !== null ? { height: hoehe, top: oben, maxHeight: '100dvh' } : undefined}
    >
      {/* Kopfzeile */}
      <header className="relative z-10 flex items-center gap-2 px-2 pt-[calc(env(safe-area-inset-top)+6px)] md:pt-2 pb-2 bg-white/55 backdrop-blur-xl border-b border-white/70">
        <Link href="/" aria-label="Zurück" className="md:hidden w-11 h-11 rounded-full flex items-center justify-center text-kh-dark active:bg-kh-bg hover:bg-kh-bg">
          <span className="msym text-[24px]">arrow_back</span>
        </Link>
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0F8A82] to-[#15363F] text-white flex items-center justify-center flex-shrink-0 md:ml-2">
          <span className="msym text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }}>forum</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-display font-bold text-[17px] text-kh-dark leading-tight">Klassenchat</div>
          <div className="text-[13px] text-kh-muted leading-tight truncate">
            {einstellungen.paused ? 'Pause' : einstellungen.test_ignore_hours ? 'Testmodus · immer offen' : offen ? `${online} in der Klasse` : `schläft · öffnet ${chatOeffnetWieder(jetzt, zeiten)}`}
          </div>
        </div>
        {istLehrperson && (
          <button onClick={() => setBlatt({ art: 'aufsicht' })} aria-label="Aufsicht" className="relative w-11 h-11 rounded-full flex items-center justify-center text-kh-dark active:bg-kh-bg hover:bg-kh-bg">
            <span className="msym text-[23px]">shield</span>
            {aufsichtZahl > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-kh-red text-white text-[11px] font-bold flex items-center justify-center">{aufsichtZahl}</span>
            )}
          </button>
        )}
        {istLehrperson && (
          <button onClick={() => setBlatt({ art: 'einstellungen' })} aria-label="Einstellungen" className="w-11 h-11 rounded-full flex items-center justify-center text-kh-dark active:bg-kh-bg hover:bg-kh-bg">
            <span className="msym text-[23px]">settings</span>
          </button>
        )}
        <button onClick={() => setBlatt({ art: 'regeln' })} aria-label="Chatregeln" className="w-11 h-11 rounded-full flex items-center justify-center text-kh-dark active:bg-kh-bg hover:bg-kh-bg">
          <span className="msym text-[23px]">info</span>
        </button>
      </header>

      {props.tabelleFehlt && (
        <div className="m-3 rounded-2xl bg-kh-amber-light text-[#7A5518] px-4 py-3 text-[15px]">
          Der Chat ist noch nicht eingerichtet (Migration <code>feature-klassenchat.sql</code> fehlt).
        </div>
      )}

      {/* Verlauf */}
      <div ref={scrollRef} onScroll={beimScrollen} className="relative flex-1 overflow-y-auto overscroll-contain px-3 pt-3" style={{ paddingBottom: fussHoehe + 8 }}>
        {/* Am Computer nicht über die volle Breite: lesbare Zeilen, eigene Blasen nicht am Rand */}
        <div className="mx-auto max-w-[860px] min-h-full flex flex-col">
        {mehrVorhanden && (
          <div className="flex justify-center mb-3">
            <button onClick={ladeAeltere} disabled={laedtAeltere} className="rounded-full bg-white/80 border border-white/90 px-4 py-2 text-[14px] font-semibold text-kh-dark shadow-sm">
              {laedtAeltere ? 'Lädt …' : 'Ältere Nachrichten'}
            </button>
          </div>
        )}

        {nachrichten.length === 0 && !props.tabelleFehlt && (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-8 py-10">
            <div className="text-[56px] leading-none mb-3" aria-hidden>👋</div>
            <div className="font-display font-bold text-[19px] text-kh-dark">Noch ist es still hier</div>
            <div className="text-[15px] text-kh-muted mt-1">Schreib die erste Nachricht an deine Klasse!</div>
          </div>
        )}

        {nachrichten.map((n, i) => {
          const vorher = nachrichten[i - 1]
          const neuerTag = !vorher || chatTag(vorher.created_at) !== chatTag(n.created_at)
          const zusammen = !neuerTag && gehoertZusammen(vorher, n)
          const zeigeNeuLinie = n.id === ersteNeue
          // Vala: Gruß nach dem Tagestrenner, Gute-Nacht vor der ersten
          // Nachricht ab 19 Uhr oder am Ende eines abgeschlossenen Tages.
          const tag = chatTag(n.created_at)
          const valaTag = istChatTag(tag, zeiten)
          const spaet = chatMinute(n.created_at) >= chatSchlussMinute(zeiten)
          const abendDavor = valaTag && spaet && (neuerTag || chatMinute(vorher.created_at) < chatSchlussMinute(zeiten))
          const naechste = nachrichten[i + 1]
          const letzteDesTages = !naechste || chatTag(naechste.created_at) !== tag
          const abendDanach = valaTag && !spaet && letzteDesTages && chatTagZuEnde(tag, jetzt, zeiten)
          return (
            <div key={n.id}>
              {neuerTag && (
                <div className="flex justify-center my-3">
                  <span className="rounded-full bg-white/70 px-3 py-1 text-[13px] font-semibold text-kh-muted shadow-[0_2px_8px_rgba(21,54,63,.06)]">{chatTagTitel(tag, jetzt)}</span>
                </div>
              )}
              {neuerTag && valaTag && <ValaBlase art="morgen" text={valaMorgen(tag)} zeit={chatStunde(zeiten.von)} />}
              {abendDavor && <ValaBlase art="abend" text={valaAbend(tag, zeiten)} zeit={chatStunde(zeiten.bis)} />}
              {zeigeNeuLinie && (
                <div className="flex items-center gap-2 my-2 text-[13px] font-semibold text-kh-teal">
                  <div className="flex-1 h-px bg-kh-teal/40" /> Neu <div className="flex-1 h-px bg-kh-teal/40" />
                </div>
              )}
              <Blase
                n={n}
                eigen={n.author_id === userId}
                zusammen={zusammen}
                leuchtet={leuchtet === n.id}
                ausgeblendet={ausgeblendet.has(n.id)}
                name={nameVon(n.author_id)}
                farbe={farbeVon(n.author_id)}
                mitglied={n.author_id ? mitgliedVon[n.author_id] : undefined}
                zitat={n.reply_to ? (nachrichtVon[n.reply_to] ?? null) : undefined}
                zitatName={n.reply_to ? nameVon(nachrichtVon[n.reply_to]?.author_id ?? null) : ''}
                zitatFarbe={farbeVon(n.reply_to ? (nachrichtVon[n.reply_to]?.author_id ?? null) : null)}
                hue={n.homework_id ? hueKarten[n.homework_id] : undefined}
                reaktionen={reaktionen.filter(r => r.message_id === n.id)}
                userId={userId}
                hilfreichZahl={hilfreich.filter(h => h.message_id === n.id).length}
                darfHilfreich={darfHilfreich(n)}
                hilfreichVonMir={hilfreich.some(h => h.message_id === n.id && h.marked_by === userId)}
                onAktionen={() => setBlatt({ art: 'aktionen', id: n.id })}
                onAntworten={() => antworten(n.id)}
                onReagieren={e => reagieren(n.id, e)}
                onZitat={() => n.reply_to && springeZu(n.reply_to)}
                onHilfreich={() => hilfreichUmschalten(n)}
              />
              {abendDanach && <ValaBlase art="abend" text={valaAbend(tag, zeiten)} zeit={chatStunde(zeiten.bis)} />}
            </div>
          )
        })}

        {/* Heute ist der Chat offen, aber noch niemand hat geschrieben:
            Vala hat trotzdem schon „aufgesperrt“. */}
        {(() => {
          const heute = chatTag(jetzt.toISOString())
          const letzte = nachrichten[nachrichten.length - 1]
          if (!istChatTag(heute, zeiten) || !chatOffen(jetzt, zeiten) || (letzte && chatTag(letzte.created_at) === heute)) return null
          return (
            <>
              <div className="flex justify-center my-3">
                <span className="rounded-full bg-white/70 px-3 py-1 text-[13px] font-semibold text-kh-muted shadow-[0_2px_8px_rgba(21,54,63,.06)]">Heute</span>
              </div>
              <ValaBlase art="morgen" text={valaMorgen(heute)} zeit={chatStunde(zeiten.von)} />
            </>
          )
        })()}
        </div>
      </div>

      {neuUnten > 0 && (
        <button onClick={() => nachUnten(true)} style={{ bottom: fussHoehe + 10 }} className="absolute left-1/2 -translate-x-1/2 z-30 rounded-full bg-kh-dark text-white pl-4 pr-3 py-2 text-[14px] font-semibold shadow-lg flex items-center gap-1">
          {neuUnten} neue <span className="msym text-[20px]">keyboard_arrow_down</span>
        </button>
      )}

      {hinweis && (
        <div role="status" style={{ bottom: fussHoehe + 14 }} className="absolute left-1/2 -translate-x-1/2 z-30 max-w-[88%] rounded-2xl bg-kh-dark text-white px-4 py-2.5 text-[15px] shadow-lg text-center">
          {hinweis}
        </div>
      )}

      {/* Eingabe oder Sperre */}
      {/* Schwebt über dem Verlauf. Der Verlauf darunter blendet sanft aus und
          scheint durch das Glas der Eingabe-Pille. */}
      <footer ref={fussRef} className="absolute inset-x-0 bottom-0 z-20 px-2.5 pt-6 pb-[calc(env(safe-area-inset-bottom)+10px)] pointer-events-none bg-gradient-to-t from-[#F7F1E7]/70 via-[#F7F1E7]/30 to-transparent [&>*]:pointer-events-auto">
        <div className="mx-auto max-w-[860px]">
        {sperre ? (
          <Sperre art={sperre} pauseText={einstellungen.pause_text} oeffnet={chatOeffnetWieder(jetzt, zeiten)} />
        ) : (
          <>
            {istLehrperson && !offen && (
              <div className="text-[13px] text-kh-muted px-3 pb-1.5">Für die Kinder ist der Chat gerade zu. Du kannst trotzdem schreiben.</div>
            )}
            {(antwortAuf || hueId) && (
              <div className="flex flex-col gap-1.5 px-1 pb-2">
                {antwortAuf && nachrichtVon[antwortAuf] && (
                  <div className="flex items-center gap-2 rounded-2xl bg-white/70 backdrop-blur-xl pl-3 pr-1 py-1.5 border-l-4 shadow-[0_4px_14px_rgba(21,54,63,.08)]" style={{ borderColor: farbeVon(nachrichtVon[antwortAuf].author_id) }}>
                    <span className="msym text-[18px] text-kh-muted">reply</span>
                    <div className="flex-1 min-w-0 text-[14px]">
                      <span className="font-semibold" style={{ color: farbeVon(nachrichtVon[antwortAuf].author_id) }}>{nameVon(nachrichtVon[antwortAuf].author_id)}</span>
                      <span className="text-kh-muted truncate block">{nachrichtVon[antwortAuf].body}</span>
                    </div>
                    <button onClick={() => setAntwortAuf(null)} aria-label="Antwort abbrechen" className="w-9 h-9 rounded-full flex items-center justify-center text-kh-muted"><span className="msym text-[20px]">close</span></button>
                  </div>
                )}
                {hueId && hueKarten[hueId] && (
                  <div className="flex items-center gap-2 rounded-xl pl-3 pr-1 py-1.5" style={{ background: `${hueKarten[hueId].subject_color}1A` }}>
                    <span className="rounded-md px-1.5 py-0.5 text-[12px] font-bold text-white" style={{ background: hueKarten[hueId].subject_color }}>{hueKarten[hueId].subject_short}</span>
                    <span className="flex-1 min-w-0 text-[14px] text-kh-dark truncate">Frage zu: {hueKarten[hueId].title}</span>
                    <button onClick={() => setHueId(null)} aria-label="HÜ entfernen" className="w-9 h-9 rounded-full flex items-center justify-center text-kh-muted"><span className="msym text-[20px]">close</span></button>
                  </div>
                )}
              </div>
            )}
            {emojisOffen && <EmojiPicker onWahl={emojiEinfuegen} />}
            <div className="flex items-end gap-1.5 rounded-[28px] p-1.5 bg-white/55 backdrop-blur-xl border border-white/80 shadow-[0_8px_24px_rgba(21,54,63,.14)]">
              <button
                onClick={() => setBlatt({ art: 'hue' })}
                aria-label="Frage zu einer Hausübung"
                className={`h-11 px-3 rounded-full flex items-center gap-1 text-[14px] font-bold flex-shrink-0 ${hueId ? 'bg-kh-teal text-white' : 'bg-kh-teal/15 text-kh-teal'}`}
              >
                <span className="msym text-[20px]">assignment</span>HÜ
              </button>
              <button
                onClick={() => setEmojisOffen(o => !o)}
                aria-label="Emojis"
                aria-expanded={emojisOffen}
                className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 ${emojisOffen ? 'bg-kh-teal text-white' : 'text-kh-teal hover:bg-kh-teal/10'}`}
              >
                <span className="msym text-[24px]">{emojisOffen ? 'keyboard' : 'mood'}</span>
              </button>
              <textarea
                ref={eingabeRef}
                value={text}
                onChange={e => setText(e.target.value.slice(0, CHAT_MAX_ZEICHEN))}
                onKeyDown={tastendruck}
                onFocus={() => { if (window.matchMedia('(pointer: coarse)').matches) setEmojisOffen(false) }}
                rows={1}
                placeholder={hueId ? 'Was ist deine Frage?' : 'Nachricht …'}
                enterKeyHint="enter"
                className="flex-1 min-w-0 resize-none max-h-[132px] bg-transparent px-2 py-[10px] text-[16px] leading-[22px] text-kh-dark placeholder:text-[#5D7486] outline-none"
              />
              <button
                onClick={senden}
                disabled={!text.trim() || sendet}
                aria-label="Senden"
                className="w-11 h-11 rounded-full bg-gradient-to-br from-[#0F8A82] to-[#1E5A78] text-white flex items-center justify-center flex-shrink-0 shadow-[0_4px_12px_rgba(30,90,120,.3)] disabled:opacity-40 disabled:shadow-none"
              >
                <span className="msym text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }}>send</span>
              </button>
            </div>
            {text.length > CHAT_MAX_ZEICHEN - 60 && (
              <div className="text-right text-[12px] text-kh-muted pr-14 pt-1">{text.length}/{CHAT_MAX_ZEICHEN}</div>
            )}
          </>
        )}
        </div>
      </footer>

      {/* Blätter */}
      {blatt && (
        <BlattRahmen onClose={() => setBlatt(null)}>
          {blatt.art === 'aktionen' && blattNachricht && (
            <div>
              <div className="flex justify-between px-2 pb-3">
                {CHAT_REAKTIONEN.map(e => {
                  const meine = reaktionen.find(r => r.message_id === blattNachricht.id && r.user_id === userId)?.emoji === e
                  return (
                    <button key={e} onClick={() => reagieren(blattNachricht.id, e)} disabled={!!sperre}
                      className={`w-12 h-12 rounded-full text-[28px] flex items-center justify-center transition-transform active:scale-125 disabled:opacity-40 ${meine ? 'bg-kh-teal-light ring-2 ring-kh-teal' : 'bg-kh-bg'}`}>
                      {e}
                    </button>
                  )
                })}
              </div>
              <div className="flex flex-col">
                {!sperre && <BlattKnopf icon="reply" text="Antworten" onClick={() => antworten(blattNachricht.id)} />}
                <BlattKnopf icon="content_copy" text="Text kopieren" onClick={() => {
                  navigator.clipboard?.writeText(blattNachricht.body).then(() => zeige('Kopiert'), () => zeige('Kopieren hat nicht geklappt.'))
                  setBlatt(null)
                }} />
                {darfHilfreich(blattNachricht) && !sperre && (
                  <BlattKnopf icon="favorite" text={hilfreich.some(h => h.message_id === blattNachricht.id && h.marked_by === userId) ? '„Hat geholfen“ zurücknehmen' : 'Hat geholfen!'} onClick={() => hilfreichUmschalten(blattNachricht)} />
                )}
                {blattNachricht.author_id !== userId && !istLehrperson && (
                  <BlattKnopf icon="flag" text="Melden" leise="Nur deine Lehrperson sieht das." onClick={() => melden(blattNachricht)} />
                )}
                {istLehrperson && (
                  <>
                    <BlattKnopf icon={ausgeblendet.has(blattNachricht.id) ? 'visibility' : 'visibility_off'} text={ausgeblendet.has(blattNachricht.id) ? 'Wieder einblenden' : 'Ausblenden'} onClick={() => ausblenden(blattNachricht)} />
                    {blattNachricht.author_id && mitgliedVon[blattNachricht.author_id] && !mitgliedVon[blattNachricht.author_id].istLehrperson && (
                      aktiveStumm.some(s => s.user_id === blattNachricht.author_id)
                        ? <BlattKnopf icon="volume_off" text={`Stummschaltung von ${nameVon(blattNachricht.author_id)} aufheben`} onClick={() => { stummAufheben(blattNachricht.author_id!); setBlatt(null) }} />
                        : <BlattKnopf icon="volume_off" text={`${nameVon(blattNachricht.author_id)} für heute stummschalten`} onClick={() => stummschalten(blattNachricht.author_id!)} />
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {blatt.art === 'hue' && (
            <div>
              <div className="font-display font-bold text-[18px] text-kh-dark px-2">Frage zu welcher HÜ?</div>
              <div className="text-[14px] text-kh-muted px-2 mt-0.5 mb-3">Deine Nachricht wird zur Frage-Karte. Erklären ja, Lösung abschreiben nein!</div>
              {props.hueAuswahl.length === 0 ? (
                <div className="text-[15px] text-kh-muted px-2 py-6 text-center">Gerade gibt es keine offenen Hausübungen. 🎉</div>
              ) : (
                <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto">
                  {props.hueAuswahl.map(h => (
                    <button key={h.id} onClick={() => { setHueId(h.id); setBlatt(null); eingabeRef.current?.focus() }}
                      className={`flex items-center gap-3 rounded-2xl border px-3 py-3 text-left ${hueId === h.id ? 'border-kh-teal bg-kh-teal-light' : 'border-kh-border bg-white'}`}>
                      <span className="rounded-lg w-10 h-10 flex items-center justify-center text-[14px] font-bold text-white flex-shrink-0" style={{ background: h.subject_color }}>{h.subject_short}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[16px] font-semibold text-kh-dark truncate">{h.title}</span>
                        <span className="block text-[13px] text-kh-muted">{h.subject} · bis {new Date(`${h.due_date}T12:00:00`).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric' })}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {blatt.art === 'regeln' && (
            <div className="px-2">
              <div className="font-display font-bold text-[18px] text-kh-dark">Unsere Chatregeln</div>
              <ul className="mt-3 space-y-2.5 text-[16px] text-kh-dark">
                <li className="flex gap-2.5"><span aria-hidden>🤝</span> Wir schreiben freundlich, so wie wir auch miteinander reden.</li>
                <li className="flex gap-2.5"><span aria-hidden>📚</span> Bei HÜ-Fragen erklären wir, wie es geht. Lösungen schicken wir nicht.</li>
                <li className="flex gap-2.5"><span aria-hidden>🙅</span> Niemand wird ausgelacht oder ausgeschlossen.</li>
                <li className="flex gap-2.5"><span aria-hidden>🚩</span> Wenn dich etwas stört: lange drücken und „Melden“.</li>
                <li className="flex gap-2.5"><span aria-hidden>🌙</span> Der Chat ist {zeiten.wochenende ? 'jeden Tag' : 'Mo–Fr'} von {zeiten.von} bis {zeiten.bis} Uhr offen.</li>
                <li className="flex gap-2.5"><span aria-hidden>👀</span> Deine Lehrperson kann alles lesen.</li>
              </ul>
              <div className="text-[14px] text-kh-muted mt-4">Tipp: Nach rechts wischen = antworten. Lange drücken = reagieren.</div>
            </div>
          )}

          {blatt.art === 'einstellungen' && (
            <Einstellungen einstellungen={einstellungen} onAendern={einstellungAendern} />
          )}

          {blatt.art === 'aufsicht' && (
            <Aufsicht
              einstellungen={einstellungen}
              meldungen={meldungen}
              stumm={aktiveStumm}
              nachrichtVon={nachrichtVon}
              nameVon={nameVon}
              onPause={pauseSetzen}
              onErledigt={meldungErledigt}
              onSpringe={springeZu}
              onStummAufheben={stummAufheben}
              onAusblenden={id => { const n = nachrichtVon[id]; if (n) ausblenden(n) }}
              ausgeblendet={ausgeblendet}
            />
          )}
        </BlattRahmen>
      )}
    </div>
  )
}

// ── Sprechblase ──────────────────────────────────────────────────────────

interface BlaseProps {
  n: ChatNachricht
  eigen: boolean
  zusammen: boolean
  leuchtet: boolean
  ausgeblendet: boolean
  name: string
  farbe: string
  mitglied?: ChatMitglied
  /** undefined = keine Antwort; null = Antwort auf eine nicht (mehr) sichtbare Nachricht */
  zitat?: ChatNachricht | null
  zitatName: string
  /** Namensfarbe der zitierten Person: tönt den Zitat-Kasten */
  zitatFarbe: string
  hue?: ChatHue
  reaktionen: ChatReaktionZeile[]
  userId: string
  hilfreichZahl: number
  darfHilfreich: boolean
  hilfreichVonMir: boolean
  onAktionen: () => void
  onAntworten: () => void
  onReagieren: (emoji: string) => void
  onZitat: () => void
  onHilfreich: () => void
}

function Blase(p: BlaseProps) {
  const [dx, setDx] = useState(0)
  const start = useRef<{ x: number; y: number; t: ReturnType<typeof setTimeout> | null; wisch: boolean } | null>(null)
  // Wann das Blatt per langem Drücken aufging: Android schickt danach noch
  // ein contextmenu, das sonst ein zweites Mal öffnen würde.
  const geoeffnet = useRef(0)

  // Langes Drücken und Wischen über Pointer-Events statt Touch-Events: so
  // gehen beide auch mit der Maus (Browser, Handy-Vorschau am Computer).
  // touch-action: pan-y lässt das senkrechte Scrollen beim Browser, die
  // waagrechte Bewegung (Wischen zum Antworten) bekommen wir.
  const beginn = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const timer = setTimeout(() => {
      if (start.current && !start.current.wisch) {
        navigator.vibrate?.(10)
        geoeffnet.current = Date.now()
        window.getSelection()?.removeAllRanges()
        start.current = null
        setDx(0)
        p.onAktionen()
      }
    }, 450)
    start.current = { x: e.clientX, y: e.clientY, t: timer, wisch: false }
  }
  const bewegung = (e: React.PointerEvent) => {
    const s = start.current
    if (!s) return
    const ddx = e.clientX - s.x
    const ddy = e.clientY - s.y
    if (Math.abs(ddx) > 10 || Math.abs(ddy) > 10) { if (s.t) clearTimeout(s.t); s.t = null }
    if (!s.wisch && ddx > 12 && Math.abs(ddy) < 24) s.wisch = true
    if (s.wisch) setDx(Math.max(0, Math.min(ddx, 90)))
  }
  const ende = () => {
    const s = start.current
    if (s?.t) clearTimeout(s.t)
    if (s?.wisch && dx > 60) { navigator.vibrate?.(8); p.onAntworten() }
    start.current = null
    setDx(0)
  }

  // Reaktionen gruppieren: Emoji → Anzahl, eigene markiert.
  const gruppen = CHAT_REAKTIONEN
    .map(e => ({ e, zahl: p.reaktionen.filter(r => r.emoji === e).length, meine: p.reaktionen.some(r => r.emoji === e && r.user_id === p.userId) }))
    .filter(g => g.zahl > 0)

  const nurEmoji = !p.hue && !p.zitat && p.zitat !== null && /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\s){1,8}$/u.test(p.n.body) && !/\d/.test(p.n.body)

  return (
    <div id={`n-${p.n.id}`} className={`relative flex gap-2 ${p.eigen ? 'justify-end' : 'justify-start'} ${p.zusammen ? 'mt-0.5' : 'mt-3'}`}>
      {/* Antwort-Pfeil, der beim Wischen erscheint */}
      <div aria-hidden className="absolute left-1 top-1/2 -translate-y-1/2 text-kh-teal transition-opacity" style={{ opacity: Math.min(dx / 60, 1) }}>
        <span className="msym text-[22px]">reply</span>
      </div>

      {!p.eigen && (
        // Nur Platzhalter: das Bild selbst hängt an der Blase (siehe unten),
        // sonst rutscht es unter die Reaktionsleiste und löst sich von der Spitze.
        <div className="w-8 flex-shrink-0" />
      )}

      <div
        className={`group max-w-[78%] md:max-w-[62%] flex flex-col ${p.eigen ? 'items-end' : 'items-start'}`}
        style={{
          transform: dx ? `translateX(${dx}px)` : undefined,
          transition: dx ? 'none' : 'transform .2s cubic-bezier(.22,1,.36,1)',
          touchAction: 'pan-y',
          // iPhone: kein System-Menü (Kopieren, Nachschlagen) beim langen Drücken
          WebkitTouchCallout: 'none',
          // Langes Drücken soll nur das Blatt öffnen, nie Text markieren
          // (auch am Computer mit gedrückter Maustaste). Kopieren geht übers Blatt.
          WebkitUserSelect: 'none',
          userSelect: 'none',
        }}
        onPointerDown={beginn}
        onPointerMove={bewegung}
        onPointerUp={ende}
        onPointerCancel={ende}
        onPointerLeave={ende}
        // Android meldet langes Drücken zusätzlich als contextmenu: nur das
        // System-Menü unterdrücken, das Blatt öffnet schon der Timer.
        onContextMenu={e => { e.preventDefault(); if (Date.now() - geoeffnet.current > 800) p.onAktionen() }}
      >
        <div className="relative flex items-center gap-1">
          {/* Am Computer: kleiner Knopf statt langem Drücken */}
          {p.eigen && <AktionenKnopf onClick={p.onAktionen} />}
          <div
            className={[
              'relative select-none',
              nurEmoji ? 'text-[40px] leading-[1.15] px-1' : 'rounded-[20px] px-3.5 py-2 text-[16px] leading-[1.4]',
              !nurEmoji && (p.eigen
                // Petrol-Verlauf, gerade dunkel genug für weiße Schrift (Kontrast AA)
                ? `bg-gradient-to-br from-[#10827A] to-[#0B6F69] text-white ${p.zusammen ? '' : 'rounded-br-none'} shadow-[0_6px_18px_rgba(15,138,130,.28)]`
                // Bewusst ohne backdrop-blur: hinter den Blasen liegt nur der ruhige
                // Verlauf, Glas brächte optisch nichts, kostet aber beim Scrollen
                // auf älteren Handys spürbar Rechenleistung (je Blase eine Ebene).
                : `bg-white text-kh-dark ${p.zusammen ? '' : 'rounded-bl-none'} shadow-[0_6px_20px_rgba(21,54,63,.08)]`),
              p.ausgeblendet ? 'opacity-45 outline-dashed outline-2 outline-kh-red' : '',
              // Sprungziel: Blase (samt Spitze) färbt sich kurz ein
              p.leuchtet ? (p.eigen ? 'chat-leuchten-eigen' : 'chat-leuchten') : '',
            ].join(' ')}
          >
            {!p.eigen && !p.zusammen && p.mitglied && (
              <div className="absolute bottom-0 -left-10 pointer-events-none">
                <Avatar name={p.mitglied.name} color={p.mitglied.avatar.color} seed={p.mitglied.avatar.seed} hairColor={p.mitglied.avatar.hairColor} skinColor={p.mitglied.avatar.skinColor} size={32} />
              </div>
            )}
            {!p.eigen && !p.zusammen && !nurEmoji && (
              <div className="text-[13px] font-bold mb-0.5" style={{ color: p.farbe }}>
                {p.name}{p.mitglied?.istLehrperson && <span title="Lehrperson" aria-label="Lehrperson" className="ml-1 inline-flex align-[-3px] w-[18px] h-[18px] rounded-full bg-kh-teal/15 text-kh-teal items-center justify-center"><span className="msym text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }}>school</span></span>}
              </div>
            )}
            {p.hue && (
              <div className={`-mx-1 mb-1.5 rounded-xl px-2.5 py-1.5 flex items-center gap-2 ${p.eigen ? 'bg-white/15' : ''}`} style={p.eigen ? undefined : { background: `${p.hue.subject_color}14` }}>
                <span className="rounded-md px-1.5 py-0.5 text-[12px] font-bold text-white" style={{ background: p.hue.subject_color }}>{p.hue.subject_short}</span>
                <span className="text-[13px] font-semibold truncate">Frage zu: {p.hue.title}</span>
              </div>
            )}
            {p.zitat !== undefined && (
              <button onClick={p.onZitat} className={`block w-full text-left -mx-1 mb-1.5 rounded-xl px-2.5 py-1.5 border-l-[3px] ${p.eigen ? 'bg-white/[.12] border-[#5FD3C8]' : ''}`}
                style={p.eigen ? undefined : { background: `${p.zitatFarbe}1F`, borderColor: p.zitatFarbe }}>
                {p.zitat ? (
                  <>
                    <div className="text-[12px] font-bold opacity-90">{p.zitatName}</div>
                    <div className="text-[13px] opacity-85 line-clamp-2">{p.zitat.body}</div>
                  </>
                ) : (
                  <div className="text-[13px] italic opacity-75">Nachricht weiter oben</div>
                )}
              </button>
            )}
            <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{p.n.body}</span>
            {!nurEmoji && (
              <span className={`float-right ml-2 mt-[6px] text-[11px] leading-none ${p.eigen ? 'text-white/75' : 'text-kh-muted'}`}>{chatUhrzeit(p.n.created_at)}</span>
            )}
            {p.ausgeblendet && <div className="text-[12px] font-semibold text-kh-red mt-1">ausgeblendet · nur du siehst das</div>}
            {/* Spitze zum Avatar hin: nur an der ersten Blase einer Gruppe,
                dort, wo auch der Avatar steht. Farbe = Blasenfarbe an dieser Ecke. */}
            {!p.zusammen && !nurEmoji && (
              <svg aria-hidden width="9" height="13" viewBox="0 0 9 13"
                className={`absolute bottom-0 ${p.eigen ? '-right-[8px]' : '-left-[8px] -scale-x-100'}`}>
                {/* Deckend und bündig an der Ecke ohne Rundung: halbdurchsichtige
                    Flächen übereinander zeigten sonst einen sichtbaren Rand. */}
                <path d="M0 0 C0.5 7 3.5 11 9 13 L0 13 Z" fill={p.eigen ? '#0B6F69' : '#FFFFFF'}
                  className={p.leuchtet ? (p.eigen ? 'chat-spitze-leuchten-eigen' : 'chat-spitze-leuchten') : undefined} />
              </svg>
            )}
          </div>
          {!p.eigen && <AktionenKnopf onClick={p.onAktionen} />}
        </div>

        {(gruppen.length > 0 || p.hilfreichZahl > 0 || (p.darfHilfreich && !p.hilfreichVonMir && p.zitat?.homework_id)) && (
          <div className={`flex flex-wrap gap-1 -mt-1.5 ${p.eigen ? 'justify-end pr-2' : 'pl-2'} relative z-[1]`}>
            {p.hilfreichZahl > 0 && (
              <span className="rounded-full bg-kh-green-light text-kh-green border border-white px-2 py-0.5 text-[13px] font-bold shadow-sm">💚 Hat geholfen</span>
            )}
            {gruppen.map(g => (
              <button key={g.e} onClick={() => p.onReagieren(g.e)}
                className={`rounded-full border px-1.5 py-0.5 text-[14px] leading-none shadow-sm flex items-center gap-1 active:scale-110 transition-transform reaktion-plopp ${g.meine ? 'bg-kh-teal-light border-kh-teal' : 'bg-white/90 border-white'} shadow-[0_2px_6px_rgba(21,54,63,.12)]`}>
                <span>{g.e}</span>{g.zahl > 1 && <span className="text-[12px] font-bold text-kh-dark">{g.zahl}</span>}
              </button>
            ))}
            {/* Unter Antworten auf die eigene HÜ-Frage: gleich hier danken können */}
            {p.darfHilfreich && !p.hilfreichVonMir && p.zitat?.homework_id && (
              <button onClick={p.onHilfreich} className="rounded-full bg-white border border-kh-green/40 text-kh-green px-2 py-0.5 text-[13px] font-semibold shadow-sm">Hat geholfen?</button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function AktionenKnopf({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Mehr" className="hidden md:flex opacity-0 group-hover:opacity-100 focus:opacity-100 w-8 h-8 rounded-full items-center justify-center text-kh-muted hover:bg-white transition-opacity">
      <span className="msym text-[20px]">add_reaction</span>
    </button>
  )
}

// ── Vala, die Ritual-Figur ───────────────────────────────────────────────
// Sperrt morgens auf und dreht abends das Licht ab. Nur Anzeige: nicht
// gespeichert, nicht antippbar, keine Reaktionen.

function ValaBlase({ art, text, zeit }: { art: 'morgen' | 'abend'; text: string; zeit: string }) {
  const abend = art === 'abend'
  return (
    <div className="flex gap-2 justify-start mt-3" role="note" aria-label={`Vala: ${text}`}>
      <div className="w-8 flex-shrink-0 self-end">
        <div className="relative w-8 h-8 rounded-full overflow-hidden ring-2 ring-white bg-[#E0F0EE] shadow-[0_2px_6px_rgba(20,40,45,.15)]">
          <Image src="/images/characters/vala.webp" alt="" fill sizes="32px" className="object-cover object-top" />
        </div>
      </div>
      <div aria-hidden className={[
        'relative max-w-[78%] md:max-w-[62%] rounded-[20px] rounded-bl-none px-3.5 py-2 text-[16px] leading-[1.4]',
        abend
          ? 'bg-gradient-to-br from-[#1E2B4A] to-[#15363F] text-white shadow-[0_6px_18px_rgba(21,40,70,.25)]'
          : 'bg-[#FFF6E3] text-kh-dark shadow-[0_2px_10px_rgba(150,110,30,.12)]',
      ].join(' ')}>
        {/* Spitze zum Avatar, gleiche Form wie bei den anderen Blasen. Abends
            die Farbe der linken unteren Ecke des Verlaufs. */}
        <svg aria-hidden width="9" height="13" viewBox="0 0 9 13" className="absolute bottom-0 -left-[8px] -scale-x-100">
          <path d="M0 0 C0.5 7 3.5 11 9 13 L0 13 Z" fill={abend ? '#193044' : '#FFF6E3'} />
        </svg>
        <div className={`text-[13px] font-bold mb-0.5 ${abend ? 'text-[#F6D58A]' : 'text-[#8A5D0F]'}`}>Vala</div>
        {text}
        <span className={`ml-2 text-[12px] align-[-1px] ${abend ? 'text-white/60' : 'text-kh-muted'}`}>{zeit}</span>
      </div>
    </div>
  )
}

// ── Sperren (Nacht, Pause, Stumm) ────────────────────────────────────────

function Sperre({ art, pauseText, oeffnet }: { art: 'aus' | 'pause' | 'nacht' | 'stumm'; pauseText: string | null; oeffnet: string }) {
  if (art === 'nacht') {
    return (
      <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#1E2B4A] to-[#15363F] text-white px-4 py-4 flex items-center gap-3.5">
        <div aria-hidden className="absolute inset-0 opacity-60 chat-sterne" />
        <div aria-hidden className="relative text-[40px] leading-none chat-mond">🌙</div>
        <div className="relative">
          <div className="font-display font-bold text-[17px]">Der Chat schläft</div>
          <div className="text-[15px] text-white/80">Er wacht {oeffnet} wieder auf. Gute Nacht! 💤</div>
        </div>
      </div>
    )
  }
  const inhalt = {
    aus: { emoji: '🔒', titel: 'Der Chat ist ausgeschaltet', text: 'Deine Lehrperson schaltet ihn wieder ein.' },
    pause: { emoji: '⏸️', titel: 'Kurze Pause', text: pauseText || 'Deine Lehrperson hat den Chat angehalten.' },
    stumm: { emoji: '🤫', titel: 'Heute nur lesen', text: 'Du kannst heute nicht mehr schreiben. Morgen geht es wieder.' },
  }[art]
  return (
    <div className="rounded-[20px] bg-kh-bg px-4 py-3.5 flex items-center gap-3">
      <div aria-hidden className="text-[32px] leading-none">{inhalt.emoji}</div>
      <div>
        <div className="font-bold text-[16px] text-kh-dark">{inhalt.titel}</div>
        <div className="text-[15px] text-kh-muted">{inhalt.text}</div>
      </div>
    </div>
  )
}

// ── Blatt von unten ──────────────────────────────────────────────────────

function BlattRahmen({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="absolute inset-0 z-30 flex items-end md:items-center justify-center" role="dialog" aria-modal="true">
      <button aria-label="Schließen" onClick={onClose} className="kein-tap absolute inset-0 bg-black/35 modal-backdrop" />
      <div className="modal-panel relative w-full md:w-[440px] max-h-[85%] overflow-y-auto bg-white rounded-t-[28px] md:rounded-[28px] px-3 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+16px)] shadow-[0_-10px_40px_rgba(20,40,45,.2)]">
        <div className="mx-auto w-10 h-1.5 rounded-full bg-kh-border mb-3 md:hidden" />
        {children}
      </div>
    </div>
  )
}

function BlattKnopf({ icon, text, leise, onClick }: { icon: string; text: string; leise?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3.5 rounded-2xl px-3 py-3 text-left active:bg-kh-bg hover:bg-kh-bg">
      <span className="msym text-[24px] text-kh-dark">{icon}</span>
      <span>
        <span className="block text-[16px] font-semibold text-kh-dark">{text}</span>
        {leise && <span className="block text-[13px] text-kh-muted">{leise}</span>}
      </span>
    </button>
  )
}

// ── Einstellungen (nur Lehrperson) ───────────────────────────────────────

function Schalter({ an, onClick, label }: { an: boolean; onClick: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={an} aria-label={label} onClick={onClick}
      className={`kein-tap relative w-[52px] h-[30px] rounded-full flex-shrink-0 transition-colors ${an ? 'bg-kh-teal' : 'bg-kh-dark/20'}`}>
      <span className={`absolute top-[3px] w-6 h-6 rounded-full bg-white shadow transition-[left] ${an ? 'left-[25px]' : 'left-[3px]'}`} />
    </button>
  )
}

function Einstellungen({ einstellungen: e, onAendern }: { einstellungen: ChatEinstellungen; onAendern: (t: Partial<ChatEinstellungen>) => void }) {
  const z = zeitenAus(e)
  const stunden = (von: number, bis: number) => Array.from({ length: bis - von + 1 }, (_, i) => von + i)
  const auswahl = 'rounded-xl border border-kh-border bg-white px-3 py-2 text-[16px] text-kh-dark outline-none focus:border-kh-teal'
  return (
    <div className="px-2 space-y-5">
      <div className="font-display font-bold text-[18px] text-kh-dark">Einstellungen</div>

      <section className="rounded-2xl bg-kh-bg px-4 py-3.5 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-[16px] font-semibold text-kh-dark">Chat eingeschaltet</div>
          <div className="text-[14px] text-kh-muted">{e.enabled ? 'Die Klasse kann lesen und schreiben.' : 'Ausgeschaltet: niemand kann schreiben, auch du nicht.'}</div>
        </div>
        <Schalter an={e.enabled} label="Chat eingeschaltet" onClick={() => onAendern({ enabled: !e.enabled })} />
      </section>

      <section>
        <div className="text-[13px] font-bold text-kh-muted uppercase tracking-wide mb-2">Öffnungszeiten für die Kinder</div>
        <div className="flex items-center gap-2 text-[16px] text-kh-dark">
          von
          <select aria-label="Öffnet um" className={auswahl} value={z.von}
            onChange={ev => onAendern({ open_from: Number(ev.target.value) })}>
            {stunden(0, z.bis - 1).map(h => <option key={h} value={h}>{h}:00</option>)}
          </select>
          bis
          <select aria-label="Schließt um" className={auswahl} value={z.bis}
            onChange={ev => onAendern({ open_until: Number(ev.target.value) })}>
            {stunden(z.von + 1, 24).map(h => <option key={h} value={h}>{h}:00</option>)}
          </select>
          Uhr
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1 text-[16px] text-kh-dark">Auch am Wochenende offen</div>
          <Schalter an={z.wochenende} label="Auch am Wochenende offen" onClick={() => onAendern({ open_weekend: !z.wochenende })} />
        </div>
        <div className="text-[14px] text-kh-muted mt-2">Du selbst kannst jederzeit schreiben. Vala begrüßt und verabschiedet die Klasse zu diesen Zeiten.</div>
        {e.test_ignore_hours && (
          <div className="mt-2 rounded-xl bg-kh-amber-light text-[#7A5518] px-3 py-2 text-[14px]">Testmodus ist an: die Zeiten gelten in dieser Klasse gerade nicht.</div>
        )}
      </section>

      <div className="text-[14px] text-kh-muted">Pause, Meldungen und Stummschaltungen findest du unter <span className="msym text-[17px] align-[-3px]">shield</span> Aufsicht.</div>
    </div>
  )
}

// ── Aufsicht (nur Lehrperson) ────────────────────────────────────────────

function Aufsicht(p: {
  einstellungen: ChatEinstellungen
  meldungen: ChatMeldung[]
  stumm: { user_id: string; until: string }[]
  nachrichtVon: Record<string, ChatNachricht>
  nameVon: (id: string | null) => string
  ausgeblendet: Set<string>
  onPause: (paused: boolean, text: string | null) => void
  onErledigt: (id: string) => void
  onSpringe: (id: string) => void
  onStummAufheben: (id: string) => void
  onAusblenden: (messageId: string) => void
}) {
  const [pauseText, setPauseText] = useState(p.einstellungen.pause_text ?? '')
  return (
    <div className="px-2 space-y-5">
      <div className="font-display font-bold text-[18px] text-kh-dark">Aufsicht</div>

      <section>
        <div className="text-[13px] font-bold text-kh-muted uppercase tracking-wide mb-2">Pause</div>
        {p.einstellungen.paused ? (
          <div className="rounded-2xl bg-kh-amber-light px-4 py-3">
            <div className="text-[15px] text-[#7A5518]">Der Chat ist für die Kinder angehalten{p.einstellungen.pause_text ? `: „${p.einstellungen.pause_text}“` : '.'}</div>
            <button onClick={() => p.onPause(false, null)} className="mt-2.5 rounded-full bg-kh-dark text-white px-4 py-2 text-[15px] font-semibold flex items-center gap-1.5">
              <span className="msym text-[20px]">play_arrow</span> Chat fortsetzen
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <input value={pauseText} onChange={e => setPauseText(e.target.value.slice(0, 200))} placeholder="Hinweis für die Kinder (optional), z. B. „Wir besprechen das morgen.“"
              className="w-full rounded-xl border border-kh-border bg-kh-bg px-3 py-2.5 text-[16px] outline-none focus:border-kh-teal" />
            <button onClick={() => p.onPause(true, pauseText.trim() || null)} className="rounded-full bg-kh-dark text-white px-4 py-2 text-[15px] font-semibold flex items-center gap-1.5">
              <span className="msym text-[20px]">pause</span> Chat anhalten
            </button>
          </div>
        )}
      </section>

      <section>
        <div className="text-[13px] font-bold text-kh-muted uppercase tracking-wide mb-2">Meldungen</div>
        {p.meldungen.length === 0 ? (
          <div className="text-[15px] text-kh-muted">Keine offenen Meldungen.</div>
        ) : (
          <ul className="space-y-2">
            {p.meldungen.map(m => {
              const n = p.nachrichtVon[m.message_id]
              return (
                <li key={m.id} className="rounded-2xl border border-kh-border px-3 py-2.5">
                  <div className="text-[13px] text-kh-muted">gemeldet von {p.nameVon(m.reported_by)}</div>
                  <div className="text-[15px] text-kh-dark mt-0.5">
                    <span className="font-semibold">{n ? p.nameVon(n.author_id) : 'Nachricht'}:</span> {n ? n.body : '(weiter oben im Verlauf)'}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {n && <button onClick={() => p.onSpringe(m.message_id)} className="rounded-full bg-kh-bg px-3 py-1.5 text-[14px] font-semibold">Zeigen</button>}
                    {n && !p.ausgeblendet.has(m.message_id) && <button onClick={() => p.onAusblenden(m.message_id)} className="rounded-full bg-kh-red-light text-kh-red px-3 py-1.5 text-[14px] font-semibold">Ausblenden</button>}
                    <button onClick={() => p.onErledigt(m.id)} className="rounded-full bg-kh-green-light text-kh-green px-3 py-1.5 text-[14px] font-semibold">Erledigt</button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section>
        <div className="text-[13px] font-bold text-kh-muted uppercase tracking-wide mb-2">Heute stumm</div>
        {p.stumm.length === 0 ? (
          <div className="text-[15px] text-kh-muted">Niemand. (Stummschalten: lange auf eine Nachricht drücken.)</div>
        ) : (
          <ul className="space-y-1.5">
            {p.stumm.map(s => (
              <li key={s.user_id} className="flex items-center justify-between rounded-2xl bg-kh-bg px-3 py-2">
                <span className="text-[15px] font-semibold text-kh-dark">{p.nameVon(s.user_id)}</span>
                <button onClick={() => p.onStummAufheben(s.user_id)} className="text-[14px] font-semibold text-kh-teal">Aufheben</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
