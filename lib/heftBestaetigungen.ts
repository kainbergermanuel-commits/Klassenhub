/** Eine Nachricht im Mitteilungsheft, die noch „Zur Kenntnis genommen“ braucht. */
export type OffeneBestaetigung = {
  id: string
  /** Anfang des Textes, einzeilig. */
  text: string
  createdAt: string
  /** Kind, in dessen Klassenheft die Nachricht liegt. */
  childId: string
  /** Nur gesetzt, wenn es Geschwister gibt, sonst wäre der Name redundant. */
  childName: string | null
  href: string
  /** Liegt im Heft eines Geschwisterkindes: der Link muss erst umschalten. */
  wechselt: boolean
}

type Zeile = { id: string; body: string; created_at: string; class_id: string }
type Kind = { id: string; full_name: string; class_id: string | null }

/**
 * Macht aus den offenen Zeilen verlinkbare Hinweise, neueste zuerst.
 * Nachrichten aus einer Klasse, in der kein Kind mehr sitzt, fallen weg:
 * dieses Heft lässt sich nicht öffnen, der Link führte ins Leere.
 */
export function offeneBestaetigungen(zeilen: Zeile[], kinder: Kind[], activeClassId: string): OffeneBestaetigung[] {
  return [...zeilen]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .flatMap(z => {
      const kind = kinder.find(k => k.class_id === z.class_id)
      if (!kind) return []
      const ziel = `/mitteilungsheft?nachricht=${z.id}`
      const wechselt = z.class_id !== activeClassId
      return [{
        id: z.id,
        text: z.body.replace(/\s+/g, ' ').trim().slice(0, 140),
        createdAt: z.created_at,
        childId: kind.id,
        childName: kinder.length > 1 ? kind.full_name.split(' ')[0] : null,
        href: wechselt ? `/api/active-child?childId=${kind.id}&next=${encodeURIComponent(ziel)}` : ziel,
        wechselt,
      }]
    })
}
