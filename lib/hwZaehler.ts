import type { createClient } from '@/lib/supabase/server'

export interface HwZahl { erledigt: number; bestaetigt: number }

/**
 * Wie viele Kinder haben jede HÜ der Klasse erledigt bzw. bestätigt?
 *
 * Die Datenbank zählt selbst: eine Zeile je HÜ statt eine je Kind und HÜ.
 * Früher kamen alle Einzelzeilen zum Server, und ab der 1000. schnitt Supabase
 * ohne Meldung ab: Die 1b zeigte dadurch bei 11 HÜ falsche Zahlen.
 *
 * Wirft bei einem Fehler: überall 0 sähe aus wie „niemand hat abgegeben“.
 */
export async function zaehleErledigungen(
  supabase: Awaited<ReturnType<typeof createClient>>, classId: string, ab: string,
): Promise<Map<string, HwZahl>> {
  const { data, error } = await supabase
    .from('homework')
    .select('id,erledigt:homework_completions(count),bestaetigt:homework_completions(count)')
    .eq('class_id', classId)
    .gte('due_date', ab)
    .not('bestaetigt.confirmed_by_parent_at', 'is', null) as unknown as {
      data: { id: string; erledigt: { count: number }[]; bestaetigt: { count: number }[] }[] | null
      error: { message: string } | null
    }
  if (error) throw new Error(error.message)
  return new Map((data ?? []).map(h => [h.id, {
    erledigt: h.erledigt[0]?.count ?? 0,
    bestaetigt: h.bestaetigt[0]?.count ?? 0,
  }]))
}
