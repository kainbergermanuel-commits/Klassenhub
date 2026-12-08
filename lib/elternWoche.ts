/**
 * Eltern-Sicht auf die Woche des Kindes (Testgelände, siehe lib/vorschau.ts).
 *
 * Grundsatz: Eltern sollen MITWISSEN, nicht kontrollieren. Die Forschung zur
 * elterlichen Hausaufgabenbeteiligung unterscheidet unterstützende von
 * kontrollierender Beteiligung; nur die erste hilft. Daraus folgt:
 *   · Oben steht nur, was Eltern SELBST tun (zu tun) oder gut wissen sollten.
 *   · Die Aufgaben des Kindes sind für Eltern Information, kein Auftrag.
 *     Eltern haken nichts für das Kind ab.
 *   · Keine Vala, keine Flammen, keine Etappen.
 *
 * Reine Funktionen, getestet in lib/elternWoche.test.mjs.
 */

import { istPruefung, schultageBis, type Wochenplan, type WocheErinnerung, type WocheTermin, type WocheHue } from './woche.ts'

/**
 * Braucht diese Erinnerung vermutlich die Eltern? Erinnerungen haben keinen
 * Typ, deshalb eine bewusst enge Wortliste (Unterschrift, Geld, Elternbrief,
 * Einverständnis). Lieber eine zu wenig als falscher Alarm. In der Oberfläche
 * heißt es entsprechend vorsichtig „Braucht vielleicht Sie“.
 */
const ELTERN_WOERTER = /unterschr|elternbrief|einverst|€|\beuro\b|geld|bezahl|zahlschein|elternabend|sprechstunde/i

export function brauchtEltern(r: Pick<WocheErinnerung, 'title' | 'description'>): boolean {
  return ELTERN_WOERTER.test(`${r.title} ${r.description ?? ''}`)
}

/** Termine, die Eltern selbst betreffen: Elternabend und schulfreie Tage
 *  (Betreuung organisieren). Vorlauf 15 Schultage, also gut drei Wochen. */
const ELTERN_KATEGORIEN = new Set(['elternabend', 'frei'])
export const ELTERN_VORLAUF_SCHULTAGE = 15

export interface ElternHinweise {
  zuTun: {
    erinnerungen: WocheErinnerung[]
    termine: WocheTermin[]
  }
  gutZuWissen: {
    /** Schularbeiten/Prüfungen in den nächsten fünf Schultagen: das Kind
     *  übt in dieser Zeit täglich kurz. Eltern dürfen abfragen, müssen nicht. */
    pruefungen: WocheTermin[]
    versaeumt: WocheHue[]
  }
}

export function elternHinweise(plan: Wochenplan, alle: { erinnerungen: WocheErinnerung[]; termine: WocheTermin[] }, heute: string): ElternHinweise {
  const kommend = (iso: string) => iso >= heute
  return {
    zuTun: {
      erinnerungen: alle.erinnerungen
        .filter(r => kommend(r.date) && schultageBis(heute, r.date) <= 5 && brauchtEltern(r)),
      termine: alle.termine
        .filter(t => ELTERN_KATEGORIEN.has(t.category) && kommend(t.start_date) && schultageBis(heute, t.start_date) <= ELTERN_VORLAUF_SCHULTAGE),
    },
    gutZuWissen: {
      pruefungen: alle.termine
        .filter(t => istPruefung(t) && t.start_date > heute && schultageBis(heute, t.start_date) <= 5),
      versaeumt: plan.versaeumt,
    },
  }
}

/** Gibt es überhaupt etwas für die Eltern-Karte (ohne HÜ-Bestätigungen)? */
export function hatHinweise(h: ElternHinweise): boolean {
  return h.zuTun.erinnerungen.length + h.zuTun.termine.length + h.gutZuWissen.pruefungen.length + h.gutZuWissen.versaeumt.length > 0
}
