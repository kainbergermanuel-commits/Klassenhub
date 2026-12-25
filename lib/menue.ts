/**
 * Gliederung des neuen Menüs (seit 25.12.2026 in allen Klassen, siehe
 * neuesMenue() in lib/vorschau.ts).
 *
 * Weniger Einträge, sortiert nach Häufigkeit statt nach Verwaltungslogik.
 * Verwandte Seiten teilen sich einen Eintrag (`familie`) und werden auf der
 * Seite selbst über Reiter gewechselt (BereichReiter). Am Handy stehen in
 * „Mehr“ trotzdem alle Seiten einzeln: dort ist Platz, und es spart einen Tipp.
 */
export type MenueRolle = 'teacher' | 'parent' | 'student'

export interface MenuePunkt {
  href: string
  icon: string
  label: string
  badge?: number
  badgeKind?: 'count' | 'new'
  /** Alle Seiten, auf denen dieser Punkt als aktiv gilt. */
  familie: string[]
  /** Eigene App, öffnet in neuem Fenster (Wortreise). */
  extern?: boolean
  /** Beginnt eine Gruppe mit dieser Überschrift. */
  gruppe?: string
}

export interface Menue {
  /** Seitenmenü am Computer. */
  seite: MenuePunkt[]
  /** Leiste am Handy, höchstens vier; „Mehr“ kommt dazu. */
  leiste: MenuePunkt[]
  /** Alles Übrige, am Handy unter „Mehr“. */
  mehr: MenuePunkt[]
}

export interface MenueStand {
  hue?: number
  erinnerungen?: number
  nachrichten?: number
  anwesenheit?: number
  chat?: number
  gutZuWissen?: number
  chatSichtbar?: boolean
  gutZuWissenSichtbar?: boolean
  wortreiseSichtbar?: boolean
}

const p = (href: string, icon: string, label: string, badge?: number, badgeKind: 'count' | 'new' = 'count'): MenuePunkt =>
  ({ href, icon, label, familie: [href], ...(badge ? { badge, badgeKind } : {}) })

export function baueMenue(rolle: MenueRolle, s: MenueStand): Menue {
  const start = p('/', 'home', 'Start')
  const hue = p('/hausaufgaben', 'assignment', 'Hausübungen', s.hue)
  const plan = p('/stundenplan', 'calendar_view_week', 'Stundenplan')
  const planung = p('/planung', 'edit_calendar', 'Planung')
  const dienste = p('/dienste', 'cleaning_services', 'Dienste')
  const gruppen = p('/gruppen', 'diversity_3', 'Lerngruppen')
  const termine = p('/termine', 'calendar_month', 'Termine')
  const erinnerungen = p('/erinnerungen', 'push_pin', 'Erinnerungen', s.erinnerungen, 'new')
  const heft = p('/mitteilungsheft', 'menu_book', 'Mitteilungsheft', s.nachrichten, 'new')
  const anwesenheit = p('/anwesenheit', 'fact_check', 'Anwesenheit', s.anwesenheit)
  const chat = s.chatSichtbar ? [p('/chat', 'forum', 'Klassenchat', s.chat, 'new')] : []
  const gzw = s.gutZuWissenSichtbar ? [p('/gut-zu-wissen', 'lightbulb', 'Gut zu wissen')] : []

  // Gibt es Neues bei den Erinnerungen, führt der gemeinsame Punkt gleich dorthin.
  const termineUndMehr: MenuePunkt = {
    ...termine,
    href: s.erinnerungen ? '/erinnerungen' : '/termine',
    label: 'Termine & Erinnerungen',
    familie: ['/termine', '/erinnerungen'],
    ...(s.erinnerungen ? { badge: s.erinnerungen, badgeKind: 'new' as const } : {}),
  }
  const g = (gruppe: string, liste: MenuePunkt[]) => liste.map((x, i) => (i === 0 ? { ...x, gruppe } : x))

  if (rolle === 'teacher') {
    const klasse = p('/klasse', 'groups', 'Klasse', s.gutZuWissen, 'new')
    return {
      seite: [
        start,
        ...g('Jeden Tag', [hue, anwesenheit, { ...plan, label: 'Stundenplan & Planung', familie: ['/stundenplan', '/planung'] }]),
        ...g('Austausch', [heft, ...chat, termineUndMehr]),
        ...g('Organisation', [{ ...klasse, label: 'Klasse & Dienste', familie: ['/klasse', '/dienste', '/gruppen'] }]),
      ],
      // Der Chat hat Vorrang vor der Anwesenheit: Die steht schon auf der
      // Startseite, neue Chatnachrichten sähe man sonst nur unter „Mehr“.
      leiste: [start, { ...hue, label: 'Hausübung' }, ...(chat.length ? [{ ...chat[0], label: 'Chat' }] : [anwesenheit]), { ...heft, label: 'Heft' }],
      mehr: [...(chat.length ? [anwesenheit] : []), termine, erinnerungen, plan, planung, klasse, dienste, gruppen],
    }
  }

  if (rolle === 'student') {
    const klasse = p('/meine-klasse', 'groups', 'Meine Klasse')
    const wortreise = s.wortreiseSichtbar ? [{ ...p('/training', 'hiking', 'Wortreise'), extern: true }] : []
    return {
      seite: [start, ...chat, ...g('Schule', [hue, ...wortreise, plan, termineUndMehr]), ...g('Klasse', [dienste, klasse])],
      // Ohne Chat rücken die Termine nach: die Leiste hat immer vier Ziele.
      leiste: [start, { ...hue, label: 'Hausübung' }, ...(chat.length ? [{ ...chat[0], label: 'Chat' }] : [termine]), { ...plan, label: 'Plan' }],
      mehr: [...wortreise, ...(chat.length ? [termine] : []), erinnerungen, dienste, klasse],
    }
  }

  return {
    seite: [
      start,
      ...g('Mein Kind', [hue, plan, anwesenheit, dienste, ...gzw]),
      ...g('Austausch', [heft, termineUndMehr]),
    ],
    leiste: [start, { ...hue, label: 'Hausübung' }, { ...heft, label: 'Heft' }, termine],
    mehr: [erinnerungen, plan, anwesenheit, dienste, ...gzw],
  }
}

/** Reiter auf den Seiten, die sich am Computer einen Menüpunkt teilen. */
export function bereichReiter(rolle: MenueRolle, pfad: string): { href: string; label: string }[] {
  const bereiche = [
    [{ href: '/termine', label: 'Termine' }, { href: '/erinnerungen', label: 'Erinnerungen' }],
    ...(rolle === 'teacher' ? [
      [{ href: '/stundenplan', label: 'Stundenplan' }, { href: '/planung', label: 'Planung' }],
      [{ href: '/klasse', label: 'Klasse' }, { href: '/dienste', label: 'Dienste' }, { href: '/gruppen', label: 'Lerngruppen' }],
    ] : []),
  ]
  return bereiche.find(b => b.some(r => r.href === pfad)) ?? []
}
