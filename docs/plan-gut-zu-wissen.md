# Plan: Gut zu wissen

Stand 23.12.2026

**Ein Satz:** Eltern halten an einer Stelle aktuell, was Lehrpersonen über ihr Kind wissen sollen und was sie erlauben. Lehrpersonen sehen es dort, wo sie es gerade brauchen.

Leitfaktoren: **von den Eltern · in 30 Sekunden · im richtigen Moment · räumt sich selbst auf**

---

> **Umgesetzt am 23.12.2026, freigegeben nur für die Testklasse 1t.** Alle drei Stufen sind gebaut.
> Voraussetzung in der Datenbank: `supabase/feature-gut-zu-wissen.sql`.
>
> Festgelegt beim Bauen:
> - Alles gilt längstens bis 31. August. Abgelaufenes sehen Lehrpersonen sofort nicht mehr, Eltern noch 30 Tage.
> - Die Einwilligung zu Gesundheitsangaben ist eine eigene Frage. Zurückziehen löscht alles außer dem Heimweg, was dieses Elternteil eingetragen oder bestätigt hat. Angaben des anderen Elternteils bleiben, solange dessen Einwilligung gilt.
> - Ein Ja, das kürzer als eine Stunde stand, gilt als Vertipper und löst kein „Bild entfernen“ aus.
> - Der Hinweis in der Agenda erscheint nur für die gerade aktive Klasse.
> - Im Termin-Formular erscheint der Knopf bei der Kategorie Ausflug, nicht über den Titel.
> - Weitere Klassen: in `lib/vorschau.ts` eintragen und in `gut_zu_wissen_klassen` freigeben, vorher Abschnitt 6 klären.

## 1. Was es ist (und was nicht)

| Gehört hinein | Gehört nicht hinein |
|---|---|
| Allergie, Unverträglichkeit, Brille, Hörhilfe | Diagnosen, Gutachten, SPF-Unterlagen |
| „Turnbefreit bis 12. Februar“ | Einzelne Fehltage (dafür gibt es Anwesenheit) |
| Heimweg, wer abholen darf | Telefonnummern und Adressen (bleiben am Notfallblatt) |
| Erlaubnis für Fotos, Website, Jahresbericht | Beobachtungen und Urteile von Lehrpersonen |
| | Streit, Sorgerecht, Heikles (gehört ins Gespräch) |

**Merksatz für alle:** Was man in vier Wochen noch wissen muss, kommt hierher. Alles andere bleibt im Mitteilungsheft.

**Zwei Teile, bewusst getrennt**, weil sie rechtlich und praktisch verschieden sind:

- **Angaben:** freier, kurzer Satz mit Gültigkeit.
- **Erlaubnisse:** feste Fragen mit Ja, Nein oder „noch offen“.

---

## 2. Die sechs Grundregeln

1. **Eltern sind die Quelle.** Nur sie tragen ein, ändern und löschen. Das ist zugleich die Zustimmung und hält den Aufwand für Lehrpersonen bei null.
2. **Lehrpersonen können vorschlagen, nicht eintragen.** Ein Vorschlag gilt erst, wenn die Familie zustimmt. Bis dahin sieht ihn nur, wer ihn geschrieben hat.
3. **Offen heißt Nein.** Eine unbeantwortete Erlaubnis zählt überall als Nein (wie auf dem bestehenden Fotoblatt).
4. **Alles läuft ab.** Spätestens mit dem Schuljahr. Verlängern ist ein Tipp.
5. **Beamer-sicher.** In Listen steht nie ein Inhalt, nur ein neutrales Zeichen. Text erst nach Antippen. Lehrpersonen projizieren oft ihren Bildschirm.
6. **Ein fehlender Eintrag bedeutet nichts.** Leere Ansichten sagen „Keine Angabe“, nie „Keine Allergien“.

---

## 3. Ansicht der Eltern

Menüpunkt **„Gut zu wissen“** im Abschnitt „Mein Kind“. Eine Seite, zwei Teile.

### 3.1 Angaben machen

Kein leeres Textfeld, sondern Kacheln, die zu einem fertigen Satz führen:

| Kachel | Satzhilfe | Gültigkeit vorbelegt |
|---|---|---|
| Allergie oder Unverträglichkeit | „Verträgt nicht: …“ + „Im Ernstfall: …“ | Schuljahr |
| Turnbefreiung | „Nicht möglich: …“ | bis Datum (Pflicht) |
| Medikament | „Braucht: … Liegt: …“ | bis Datum oder Schuljahr |
| Sehen und Hören | „Sitzt am besten: …“ | Schuljahr |
| Heimweg und Abholen | „Geht allein / wird abgeholt von …“ | Schuljahr |
| Etwas anderes | freier Satz, höchstens 200 Zeichen | bis Datum oder Schuljahr |

Ablauf: Kachel → Satz → „Gilt bis“ → **Vorschau „So sehen es die Lehrpersonen“** → Speichern.

- Unter dem Speichern-Knopf steht namentlich, wer es sieht: „Sichtbar für die 8 Lehrpersonen der Klasse“, aufklappbar. Kinder und andere Eltern sehen nichts.
- Bei der ersten Gesundheitsangabe bestätigt die Familie ausdrücklich die Speicherung und Sichtbarkeit.
- **Medikamente:** Der Eintrag informiert nur. Ob und wie die Schule ein Medikament verabreicht, braucht eine eigene Vereinbarung. Das steht direkt an der Kachel.
- Schalter **„Im Notfall wichtig“** nur bei Allergie und Medikament. Diese Einträge stehen immer zuoberst. Direkt daneben der Hinweis: „Bitte zusätzlich persönlich mit dem Klassenvorstand besprechen.“

### 3.2 Erlaubnisse

Drei Fragen (seit 23.12.2026, vorher neun). Was sich im Schulalltag nicht einhalten lässt, wird nicht gefragt:

- **Klasse und Schulalltag:** Klassenfoto, Ausflüge, Feste, Unterricht. Nur Schule und Familien der Klasse.
- **Website und Jahresbericht:** öffentlich.
- **Social Media der Schule:** öffentlich.

Darüber steht der Zweck (`FOTO_RAHMEN`), er wird mit jeder Antwort als Wortlaut gespeichert. **Namen** sind keine Frage, sondern eine feste Regel: keine Namen neben Bildern auf Website und Social Media. Feinere Wünsche klären die Eltern direkt mit dem Klassenvorstand.

Später erweiterbar, zum Beispiel um „darf bei Stundenentfall früher allein heimgehen“.

- Jede Zeile einzeln, **ohne Vorauswahl und ohne „Alles erlauben“**. Ein Sammelhaken wäre nicht wirksam.
- Antwort jederzeit änderbar. Darunter steht klein: „Ja seit 12. Jänner“.
- Bei Widerruf ein ehrlicher Satz: Gedrucktes lässt sich nicht zurückholen, Digitales wird entfernt. Dafür bekommen Klassenvorstand oder zuständige Person einen Hinweis, sonst bliebe das Bild online.

### 3.3 Wenig Arbeit, auch auf Dauer

- **Startseite „Für Sie“:** nur wenn etwas zu tun ist („3 Erlaubnisse offen“, „Vorschlag von Frau … prüfen“, „Turnbefreiung endet Freitag“). Gleiche Kacheln wie bei den offenen Bestätigungen.
- **Ablauf:** drei Tage vorher „Verlängern oder auslaufen lassen?“. Ohne Antwort läuft der Eintrag aus.
- **Schulbeginn:** „Stimmt das noch?“ Alle Angaben auf einer Seite, je Zeile Ja oder Ändern.

---

## 4. Ansicht der Lehrpersonen

### 4.1 Überblick der Klasse: nach Situation, nicht nach Kategorie

Niemand denkt „Ich öffne die Kategorie Gesundheit“. Man denkt „Wir gehen gleich schwimmen“. Oben auf der Seite „Klasse“ stehen deshalb vier Fragen:

| Knopf | Zeigt |
|---|---|
| **Essen und Ausflug** | Allergien, Medikamente, Heimweg |
| **Sport** | Turnbefreiungen, Verletzungen, Notfallwichtiges |
| **Foto-Check** | erst Zweck wählen, dann Ergebnis |
| **Heimweg** | wer allein geht, wer abgeholt wird |

**Foto-Check** ist die nützlichste Einzelansicht: Zweck „Website“ antippen, und es erscheint „12 dürfen · 4 nicht“ mit den vier Namen. „Offen“ steht dabei unter „nicht“, aber gekennzeichnet, damit man nachfragen kann. Optional Kinder am Bild antippen und die Antwort „Dieses Bild darf auf die Website“ bekommen.

Wichtig aus dem Fotoblatt: Kinder ohne Erlaubnis werden nie sichtbar ausgeschlossen. Der Foto-Check trägt daher den Hinweis „Nicht vor der Klasse öffnen“.

### 4.2 Beim einzelnen Kind

- In der Klassenliste ein neutrales Info-Zeichen, sobald es etwas gibt. Gleiches Zeichen für alles.
- Das bestehende Seitenfenster (heute nur Hausübungen) wird zum **Kinderblatt**: zuerst „Gut zu wissen“, darunter die Hausübungen.
- Dasselbe Zeichen im Kopf des Mitteilungshefts der Familie.

### 4.3 Im richtigen Moment

- **Termin anlegen:** Bei Ausflug oder Sportveranstaltung erscheint „Für diese Klasse gibt es 3 Angaben“ mit Link zur passenden Ansicht.
- **Ausflugsblatt:** druckbare Seite für die Tasche, mit Datum und „Nach dem Ausflug vernichten“. Nötig, weil es unterwegs oft kein Netz gibt.
- **Heutige Agenda:** „Turnen: 2 Kinder befreit“, ohne Namen. Erst in Stufe 3, weil der Lehrer-Stundenplan die Klasse nur als freien Text kennt.
- **Neu-Markierung:** Jede Lehrperson sieht, was seit ihrem letzten Blick dazukam. Push nur ohne Namen und Inhalt.

### 4.4 Aus dem Mitteilungsheft

Eltern werden weiter ins Heft schreiben. Bei jeder Elternnachricht gibt es deshalb **„Für Gut zu wissen vorschlagen“**: Kachel wählen, Satz ist vorbefüllt, absenden. Die Familie bekommt „Dürfen wir uns das merken?“ mit Ja, Ändern und Nein. Aufwand für beide Seiten: wenige Sekunden. Tut es niemand, ist es wie heute.

---

## 5. Ein Name ist schon vergeben

Auf der Eltern-Startseite heißt ein Abschnitt bereits „Gut zu wissen“ (Schularbeiten, Ferien). Zwei Dinge mit gleichem Namen verwirren. Vorschlag: Der Abschnitt wird zu **„Zur Info“**, das neue System behält „Gut zu wissen“.

---

## 6. Datenschutz

**Bereits gegebenes Versprechen.** Das Kontakt- und Notfallblatt sagt den Eltern, dass die Gesundheitsangaben nur der Klassenvorstand und im Bedarfsfall die Schulleitung sieht und dass sie nicht in die App eingetragen werden. Daher:

- Nichts vom Papier abtippen. Eltern geben selbst ein.
- Papier und App gelten nebeneinander. Bei Widerspruch gilt das Neuere, bei Erlaubnissen im Zweifel Nein.

**Mit der Schulleitung zu klären, vor der ersten echten Klasse:**

1. Freigabe für Gesundheitsangaben in der App (besondere Kategorie, Art. 9 DSGVO) und die passende Rechtsgrundlage. Einwilligung muss freiwillig sein: Wer nichts einträgt, darf keinen Nachteil haben.
2. Ob die digitale Erlaubnis das unterschriebene Fotoblatt ersetzt oder ergänzt.
3. Ob ältere Kinder (4. Klasse, um 14) bei Bildern selbst mitentscheiden müssen.
4. Wer Fotos von Website und Social Media entfernt, wenn widerrufen wird.
5. Vollzugriff des Entwicklers auf die Datenbank (offener Punkt 3.2 in `datenbestand.md`). Er wiegt mit Gesundheitsdaten schwerer.

**Löschregeln**

| Was | Wann weg |
|---|---|
| Von Eltern gelöschte Angabe | sofort, endgültig |
| Abgelaufene Angabe | sofort unsichtbar, nach 30 Tagen gelöscht |
| Alles nicht Verlängerte | Ende des Schuljahres |
| Abgelehnter oder liegen gebliebener Vorschlag | nach Ablehnung sofort, sonst nach 30 Tagen |
| Verlauf der Erlaubnisse (Nachweis) | wenn das Kind die Schule verlässt |

**Forschung:** Angaben und Erlaubnisse sind kein Forschungsmaterial. Freischaltung in Klassen mit laufender Erhebung mit Datum im Feldstand vermerken.

**App-Texte:** Datenschutzseite (heute: „Angaben zur Gesundheit gehören nur dann in die App, wenn …“) und `datenbestand.md` gleichzeitig mit der Freischaltung anpassen.

---

## 7. Technik

**Tabellen** (eine Migration, mit expliziten GRANTs, plus Rollback)

- `child_infos`: Kind, Art, Text, Ernstfall-Text, notfallwichtig, gültig bis, Zustand (`vorgeschlagen`, `aktiv`), erstellt von, bestätigt von und wann, Bezug zur Heft-Nachricht (optional)
- `child_permissions`: Kind, Frage, Textfassung, Antwort, beantwortet von und wann. **Nur anhängen, nie überschreiben:** gültig ist die neueste Zeile, der Rest ist der Nachweis.
- `child_info_reads`: Lehrperson, Klasse, zuletzt angesehen

**Fragenkatalog im Code**, mit Fassungsnummer. Ändert sich der Sinn einer Frage, gilt sie wieder als offen. Eine alte Zustimmung darf nie für einen neuen Zweck gelten.

**Rechte (RLS)**

| Wer | Darf |
|---|---|
| Eltern | Angaben und Erlaubnisse der eigenen Kinder lesen und schreiben (`my_child_ids()`) |
| Lehrpersonen | Aktives der Kinder ihrer Klassen lesen, eigene Vorschläge anlegen und zurückziehen |
| Kinder | nichts |

- Die Klasse wird **nie mitgespeichert**, sondern über das Kind bestimmt. So stimmen Klassenwechsel und Geschwister in zwei Klassen von selbst.
- Zustimmung läuft über eine Datenbankfunktion, die nur das Elternteil ausführen kann. Eine Lehrperson kann keine Erlaubnis setzen, auch nicht über die Schnittstelle.
- Abgelaufenes blendet schon die Leseregel aus, nicht erst die Oberfläche.
- Rollenvorschau: nur ansehen, wie im Mitteilungsheft.
- Schalter pro Klasse in `lib/vorschau.ts` und zusätzlich in der Datenbank, wie beim Klassenchat.

**Betroffene Stellen:** neue Seite für Eltern, `klasse/page.tsx`, `StudentHomeworkPanel.tsx`, `MessageThread.tsx`, `ElternWocheHome.tsx`, `ParentHome.tsx`, `AddEventModal.tsx`, Navigation in `layout.tsx`, Push-Cron.

---

## 8. Stufen

| Stufe | Inhalt | Wo |
|---|---|---|
| **1 · Kern** | Angaben, Erlaubnisse, Kinderblatt, vier Situationen mit Foto-Check, Ablauf | 1t |
| **2 · Alltag** | Vorschlag aus dem Heft, Hinweise auf der Startseite, Erinnerung vor Ablauf, Ausflugsblatt, Löschlauf | 1t, danach erste echte Klasse |
| **3 · Mitdenken** | Hinweis bei Terminen, Neu-Markierung, Turnen in der Agenda, „Stimmt das noch?“ zum Schulbeginn | nach vier Wochen Praxis |

Echte Klassen erst nach Stufe 2 und nach der Freigabe. Ohne den Vorschlag aus dem Heft bliebe das Wichtigste weiter dort liegen.

**Einführung:** ein kurzer Elternbrief und eine Karte auf der Startseite, „5 Minuten, einmal im Jahr“. Zuerst die Erlaubnisse, weil dort fast jede Familie etwas zu beantworten hat. Die Angaben sind freiwillig.

**Nach vier Wochen prüfen:** Haben mindestens 13 von 16 Familien die Erlaubnisse beantwortet? Hat jede Lehrperson der Klasse den Überblick mindestens einmal geöffnet? Wenn nicht: vereinfachen statt ausbauen.

---

## 9. Prüfliste vor der Freischaltung

- Regeltest mit echten Testkonten: Kind sieht nichts, fremde Eltern sehen nichts, Lehrperson einer anderen Klasse sieht nichts
- Lehrperson kann keine Erlaubnis setzen und keinen Vorschlag selbst bestätigen
- Geschwister in zwei Klassen: jede Klasse sieht nur ihr Kind
- Offene Erlaubnis zählt im Foto-Check als Nein, Widerruf wirkt sofort
- Ablauf um Mitternacht nach Wiener Zeit, letzter Tag zählt noch mit
- Push und Listen enthalten weder Namen noch Inhalte
- Handy: lange Namen, 16-px-Schrift, Tippflächen ab 44 px, Winterbild im Hintergrund
- Ausflugsblatt auf Papier lesbar

---

## 10. Risiken

| Risiko | Gegenmittel |
|---|---|
| Jemand verlässt sich auf eine leere Liste | „Keine Angabe“ statt „Keine“, Notfallblatt bleibt gültig |
| Eltern tragen nichts ein | Erlaubnisse zuerst, Vorschlag aus dem Heft |
| Angaben veralten | alles läuft ab, Verlängern mit einem Tipp |
| Getrennt lebende Eltern teilen ein Familienkonto | Änderungen zeigen Datum, bei Uneinigkeit gilt Nein und das Gespräch |
| Supplierende sehen nichts, weil sie der Klasse nicht zugeordnet sind | Ausflugsblatt oder Info durch den Klassenvorstand, kein allgemeiner Zugriff |
| System wird zur Akte | keine Lehrernotizen, kurze Texte, Löschregeln |

---

## 11. Offene Entscheidungen

1. **Wer trägt ein?** Empfehlung: nur Eltern, Lehrpersonen schlagen vor.
2. **Wer sieht Gesundheitsangaben?** Empfehlung: alle Lehrpersonen der Klasse. Eine Allergie, die nur der Klassenvorstand kennt, hilft beim Ausflug mit einer Kollegin nicht.
3. **Abschnitt auf der Startseite umbenennen** in „Zur Info“? Empfehlung: ja.
