/** Einmalige Weihnachtspost im Mitteilungsheft (Weihnachten 2026).
 *
 *  Eine Nachricht der Lehrerseite, deren erste Zeile zwischen zwei Tannenbäumen
 *  steht („🎄 Frohe Weihnachten! 🎄“), erscheint als Weihnachtskarte.
 *  Gilt nur für Nachrichten aus diesen Ferien; sie behalten die Karte danach.
 *  In Vorschau, Push und Listen bleibt alles normaler Text.
 */
const VON = Date.parse('2026-12-23T00:00:00+01:00')
const BIS = Date.parse('2027-01-07T00:00:00+01:00')

export function weihnachtspost(
  m: { body: string; created_at: string; sender_id: string | null; parent_id: string },
): { titel: string; text: string } | null {
  if (m.sender_id === m.parent_id) return null
  const zeit = Date.parse(m.created_at)
  if (!(zeit >= VON && zeit < BIS)) return null
  const treffer = m.body.trim().match(/^🎄[ \t]*([^\n🎄]*[^\s🎄])[ \t]*🎄[ \t]*\r?\n\s*([\s\S]+)$/u)
  return treffer ? { titel: treffer[1], text: treffer[2] } : null
}
