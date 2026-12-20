# Plan: Fehlstunden pro Fach + schulfreie Tage

Stand 20.12.2026 · Anlass: Frage nach Fehlstunden pro Fach (primär 2a)

## Ausgangslage

- `attendance` hat pro Kind und Tag eine Zeile: `status`, `late`, `gone_from_slot`. Es gibt kein Fach und keine Stunde.
- Fehlstunden gibt es schon: `lib/attendanceHours.ts` rechnet Fehltage gegen den Stundenplan des Wochentags um, aber nur als Gesamtzahl.
- Schulfreie Werktage kennt die App nicht (`lib/date.ts`, `isSchoolday` = nur Mo–Fr). Deshalb sind die Nenner der Quoten zu groß (2a: 7 Werktage zu viel), die Fehlzahlen selbst stimmen.
- Der Stundenplan der 2a (29 Stunden) wurde zuletzt am 14./15.09. geändert, laut Manuel hat sich seit Schulbeginn kein Plan geändert.

## Festlegungen (mit Manuel besprochen)

1. **Supplierungen zählen** als versäumte Stunde, und zwar im **Fach laut Stundenplan**.
2. **Ausfälle**: Es ist nichts ausgefallen. Für Sonderfälle gibt es die Korrektur im Dialog (Schritt 4).
3. **Schulfrei** kommt aus den Terminen mit der Kategorie `frei`. Es gibt keinen eigenen Ferienkalender: Was den Eltern als schulfrei angekündigt wird, zählt auch in der Statistik nicht.
4. **Der Stundenbezug wird beim Speichern festgehalten** (Momentaufnahme) und nicht bei jeder Auswertung neu ausgerechnet. Spätere Stundenplanänderungen verschieben die Vergangenheit dann nicht.
5. Die Fach-Auswertung ist **ein Überblick für Lehrpersonen** und keine amtliche Zahl. Zunächst sehen Eltern und Kinder kein Fachmuster.

## Bereits erledigt (20.12.)

Ich habe die Schulfrei-Termine per Service-Key nachgetragen (keine Benachrichtigung):

| Klasse | Herbstferien 26.10.–02.11. | schulautonom 07.12. | Feiertag 08.12. |
|---|---|---|---|
| 2a | neu | neu | neu |
| 1b | neu | war schon da | neu |
| 4a | war schon da (ab 24.10., Sa) | war schon da | war schon da |

2b und 1t/4t habe ich nicht angefasst.

## Schritte

### 0 · Rückkehrpunkt
`git tag -a stand-2026-12-XX` vor dem ersten Commit.

### 1 · Schulfreie Tage in der Statistik (klein, ohne Migration)
- Neu: `lib/schulfrei.ts` mit `freeDaysFrom(events)` → `Set<ISO-Datum>` (mehrtägige Termine ausrollen, nur Mo–Fr).
- `isSchoolday(date, frei?)` bekommt ein optionales Set. Die Regel bleibt an einer Stelle.
- `attendanceStats` (`weekdayCountBetween`) und `attendanceHours` (`scheduledHoursBetween`) ziehen schulfreie Tage im Nenner ab.
- `page.tsx` lädt die `frei`-Termine der Klasse mit (Lehrer- und Elternansicht).
- Der Hinweis „ohne Ferienabzug" entfällt. Gibt es bei einer Klasse keinen einzigen `frei`-Termin, kommt stattdessen der Hinweis „Schulfreie Tage nicht eingetragen".
- Der Eintragungsdialog warnt, wenn jemand einen Fehltag auf einen schulfreien Tag legt (nicht sperren).
- Tests: Herbstferien-Woche, eintägiger Feiertag, Termin über ein Wochenende.

### 2 · Migration: Stunden-Momentaufnahme
`supabase/add-attendance-lessons.sql` (+ `rollback-…`):
- Spalte `lessons jsonb not null default '[]'`, Form `[{"slot":3,"subject":"M"}, …]`.
- Spalte `lessons_source text` (`auto` | `manuell` | `nachgetragen`).
- Spalte `late_until_slot smallint null`: Bis zu welcher Stunde ein Kind fehlte, als Gegenstück zu `gone_from_slot`.
- **Trigger `before insert or update`** (security definer): Ist `lessons_source <> 'manuell'`, berechnet er `lessons` aus `class_timetable_entries` des Wochentags, abhängig von Status, `gone_from_slot` und `late_until_slot`.
  - Warum ein Trigger statt App-Code: Es gibt sechs Schreibwege (`setAttendanceStatus`, `setAttendancePartial`, `setBulkAbsence`, `reportAbsence` der Eltern …), und Eltern dürfen `class_timetable_entries` nicht lesen. Ein Trigger deckt alle Wege ab, auch künftige.
- GRANTs explizit (Regel ab 30.10.).
- ⚠️ Prüffrage vorab: Eltern lesen `timetable_entries` (den gepushten Plan pro Kind), Lehrer `class_timetable_entries`. Vor dem Bau stichprobenartig für die 2a abgleichen, ob beide gleich sind. Maßgeblich ist die Klassenvorlage.

### 3 · Nachtragen der alten Einträge
- Ein Skript in `scripts/`, das alle bestehenden Zeilen einmal „anstößt", sodass der Trigger rechnet. `lessons_source = 'nachgetragen'`.
- Alte Verspätungen ohne Stunde bekommen `late_until_slot = 1`.
- Erste Schulwoche (07.–11.09.): Der Plan stand in der App erst ab 14.09. Der Trigger nimmt den heutigen Plan, was laut Manuel stimmt.
- Vorher und nachher die Gesamt-Fehlstunden pro Klasse vergleichen. Sie müssen gleich bleiben (außer bei Verspätungen, die jetzt Stunden kosten, siehe Frage A).

### 4 · Eingabe
- `PartialAbsenceModal`: Bei „zu spät" gibt es zusätzlich „bis Stunde X" (optional, Standard 1).
- Im Dialog steht klein „Betroffen: M, E, D, BSP (4 Std.)". Antippen öffnet die Liste zum Abhaken oder Tauschen und setzt `lessons_source = 'manuell'`. Für Sonderfälle wie Ausflüge, nicht Pflicht.

### 5 · Auswertung
- `attendanceHours` zählt künftig aus `lessons` statt aus dem Stundenplan. Gesamt-Fehlstunden = Länge der Liste.
- Neu in der Lehrer-Statistik (`StatsView`): **Fehlstunden pro Fach**. Für die Klasse als Balken pro Fach, pro Kind als Zeile in der Kinder-Ansicht. Optional als Quote je Fach (versäumt / angesetzt, Nenner ohne schulfreie Tage).
- Eltern- und Schüleransicht bleiben unverändert (Festlegung 5).

### 6 · Prüfen und ausrollen
- Tests für Trigger-Logik (ganzer Tag, ab Stunde, bis Stunde, manuell) und Fach-Aggregation.
- Live gegen die 2a: Stichprobe von drei Kindern von Hand nachrechnen.
- Reihenfolge: Migration einspielen → Nachtrag → Code deployen (Deploy-Reihenfolge-Regel).

## Offene Fragen an Manuel

- **A · Verspätung = Fehlstunde?** Bisher zählt eine Verspätung bewusst nicht als Fehlstunde. Wenn mit „bis Stunde X" erfasst wird, soll sie dann als versäumte Stunde zählen, oder nur als Anzahl Verspätungen, wie bisher?
- **B · Die 2a ist nicht Manuels Klasse.** Wer sieht die Fach-Auswertung: nur der/die KV der Klasse oder alle Lehrpersonen der Klasse?
- **C · 2b** hat ebenfalls keine Schulfrei-Termine. Nachtragen?

## Aufwand

Schritt 1 ist ein kleiner, eigener Commit und schon allein nützlich. Die Schritte 2–5 sind ein mittlerer Umbau mit einer Migration. Rollback: Spalten und Trigger droppen, die alte Rechnung bleibt im Git.
