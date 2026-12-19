# Plan: Klassenchat

Stand 19.12.2026 · nur Plan, nichts gebaut

Leitfaktoren: **Spaß · cool · hilfreich · einfach · Handy zuerst**
Grundsatz: Für die Kinder fühlt er sich wie ein echter Chat an. Die Schutzregeln sind da, drängen sich aber nicht auf.

---

## 1. Was der Chat ist (und was nicht)

- **Ein Kanal pro Klasse.** Alle Kinder der Klasse und die Lehrperson. Keine Privatnachrichten, keine Gruppen in der Gruppe.
- **Eltern lesen nicht mit und schreiben nicht.** Es ist der Raum der Kinder. Die Eltern erfahren im Elternbrief, dass die LP mitliest.
- **Nur Text, Emojis und Klassen-Sticker.** Keine Fotos, keine Dateien, keine Links nach außen (Links werden als Text angezeigt, nicht klickbar).
- **Öffnungszeiten:** Schultage 7:00–19:00. Außerhalb „schläft“ der Chat.

---

## 2. Spaß und „cool“: was ihn zu einem Chat macht, den die Kinder wollen

**Im ersten Wurf**
1. **Sofort da.** Nachrichten erscheinen ohne Neuladen (Realtime). Das ist das wichtigste Gefühl eines echten Chats.
2. **Reaktionen per langem Druck** auf eine Nachricht: 6 feste Emojis (👍 😂 ❤️ 😮 🙏 🔥). Kleine Plopp-Animation in der Bewegungssprache der App.
3. **Antworten per Wischen** nach rechts auf eine Nachricht (wie in bekannten Messengern). Das Zitat erscheint klein über der Antwort.
4. **Klassen-Sticker:** 8–12 eigene Sticker im Stil der App (Murmeltier/Begleiter: „Hilfe!“, „Geschafft!“, „Danke!“, „Hä?“). Kostet einmal Bildarbeit und macht den Chat unverwechselbar zu *eurem* Chat.
5. **Der Chat schläft:** Nach 19 Uhr eine liebevolle Nachtansicht (Mond, schlafendes Murmeltier, „Morgen um 7 geht's weiter“). Die Sperre wirkt dadurch wie ein Teil der Welt und nicht wie ein Verbot.
6. **Eigene Farbe pro Kind:** Jedes Kind wählt einmal eine Namensfarbe aus einer festen, kontraststarken Palette.

**Später (wenn der Chat angenommen wird)**
- **Abstimmungen** („Was machen wir am Wandertag?“): Die LP oder Kinder erstellen eine Umfrage mit 2–4 Antworten. Macht Spaß und ist echte Mitbestimmung.
- **Tagesfrage** der LP am Morgen („Was war euer Highlight am Wochenende?“). Gibt Schreibanlässe für stille Kinder.
- **Schreibt gerade…**-Anzeige.

---

## 3. Hilfreich: HÜ-Hilfe als Teil des Chats

- Im Eingabefeld gibt es den Knopf **„HÜ“**. Er öffnet eine Liste der offenen Hausaufgaben. Wählt das Kind eine aus, wird die Nachricht zur **Frage-Karte** (Fach-Farbe, Titel der HÜ, „Frage zu …“).
- Frage-Karten sind im Chat deutlich sichtbar. Antworten darauf laufen per Wischen wie jede andere Antwort.
- Das fragende Kind kann eine Antwort mit **„Hat geholfen!“** markieren. Die helfende Person bekommt einen kleinen Dank angezeigt. Es gibt **keine Rangliste** und keine Punkte. Einsatz wird sichtbar gemacht, ohne Vergleich (wie im restlichen ClassHaven).
- In der HÜ-Detailansicht steht ein Hinweis „2 Fragen im Chat“ mit Sprung dorthin. So finden auch Kinder Hilfe, die später dazukommen.
- **Regel, die mit der Klasse erarbeitet wird:** „Erklären ja, Lösung abschreiben nein.“ Technisch nicht erzwingbar, dafür ist die Regel da.

---

## 4. Einfach und Handy zuerst

**Aufbau des Bildschirms**
- Der Chat ist **Vollbild**: oben schmale Kopfzeile (Klassenname, Anzahl online, Zurück), darunter der Verlauf, unten das Eingabefeld. Keine Seitenleisten, keine Karten drumherum.
- **Eingabefeld unten, im Daumenbereich**, mit Rand für die Home-Leiste (safe-area). Rechts ein runder Senden-Knopf, links „HÜ“ und „Sticker“.
- **Tastatur-Falle iOS:** In der installierten PWA verschiebt die Tastatur sonst das Layout. Lösung über `visualViewport`, damit Eingabefeld und letzte Nachricht sichtbar bleiben. Muss auf einem echten iPhone geprüft werden, nicht nur im Browser.
- **Eigene Nachrichten rechts**, die anderen links mit Namen in der Namensfarbe. Mehrere Nachrichten hintereinander werden zusammengefasst (Name nur einmal).
- **Neue Nachrichten:** Wer hochgescrollt hat, sieht unten eine Pille „3 neue ↓“, statt weggerissen zu werden.
- **Schrift mindestens 16 px**, große Tippflächen (mindestens 44 px), guter Kontrast (Website-Prüfroutine gilt auch hier).

**Wo der Chat zu finden ist**
- Eigener Punkt in der unteren Navigation für Kinder (Sprechblasen-Icon) mit **Zahl ungelesener Nachrichten** (NavBadge gibt es schon).
- Auf „Meine Woche“ eine kleine Zeile „Im Chat: 5 neue Nachrichten“, nur wenn es Neues gibt.

**Benachrichtigungen (sparsam)**
- Push **nur**, wenn jemand auf die eigene Nachricht antwortet oder die eigene HÜ-Frage beantwortet wird. Nicht bei jeder Nachricht.
- Kein Push außerhalb der Öffnungszeiten. Eigener Schalter in den Einstellungen (Push-Schalter je Art gibt es schon).

---

## 5. Aufsicht: wenig Aufwand für dich

| Werkzeug | Wirkung |
|---|---|
| **Ausblenden** (langer Druck → „Ausblenden“) | Nachricht verschwindet für alle, bleibt für dich sichtbar und nachvollziehbar |
| **Melden** (für Kinder) | Kind meldet eine Nachricht, nur du siehst die Meldung. Ein Kind soll nie allein mit etwas Verletzendem bleiben |
| **Pause** | Chat für die ganze Klasse anhalten, mit Hinweistext („Wir besprechen das morgen“) |
| **Stummschalten** | Ein Kind darf für den Rest des Tages lesen, aber nicht schreiben |

Bewusst **nicht**: Wortfilter (unzuverlässig, Kinder umgehen ihn als Spiel) und gelöschte Nachrichten ohne Spur.

Für Kinder sichtbar ist nur: „Die Lehrperson kann den Chat lesen.“ (dezent im Kopf des Chats und in den Regeln).

---

## 6. Technik

**Datenbank (eine Migration, mit GRANTs)**
- `class_chat_messages`: id, class_id, author_id, body (max. 500 Zeichen), reply_to, homework_id (optional, für Frage-Karten), sticker (optional), hidden_at, hidden_by, created_at
- `class_chat_reactions`: message_id, user_id, emoji (je Person ein Emoji pro Nachricht)
- `class_chat_helpful`: message_id (Antwort), marked_by
- `class_chat_reports`: message_id, reported_by, created_at
- `class_chat_state`: class_id, paused, pause_text; Stummschaltungen: class_id, user_id, until
- Lesestand: `class_chat_reads`: user_id, class_id, last_read_at (für Ungelesen-Zahl)

**Zugriffsregeln (der heikelste Teil)**
- Lesen: Kinder der Klasse und Lehrpersonen der Klasse. Eltern nicht.
- Schreiben: nur Kinder und LP der Klasse, nur innerhalb der Öffnungszeiten, nicht bei Pause oder Stummschaltung. **In der Datenbank durchgesetzt**, nicht nur in der Oberfläche.
- Ausgeblendete Nachrichten: Kinder sehen sie nicht mehr, die LP schon.
- Öffnungszeiten als eine Datenbank-Funktion, abgestimmt mit der Schultag-Regel aus `lib/date.ts` (Wochenende zählt nicht).
- Prüfung mit echten Kinder- und Elternkonten in der 1t, nicht mit der Rollen-Vorschau (die umgeht die RLS).

**Realtime**
- Supabase Realtime auf `class_chat_messages` und Reaktionen, gefiltert auf die Klasse. Neu in ClassHaven, aber Standard.
- Beim Öffnen werden die letzten 50 Nachrichten geladen, ältere erst beim Hochscrollen.

**Gratis-Plan**
- Nur Text, 500 Zeichen, Öffnungszeiten, kein Bildupload: weit unter allen Grenzen (Rechnung siehe Gespräch vom 19.12.).
- Aufräumen: Nachrichten älter als das Schuljahr werden im Sommer gelöscht (auch datenschutzmäßig sinnvoll).

**Schalter**
- In `lib/vorschau.ts` eine eigene Liste `CHAT_KLASSEN`. Zuerst nur 1t.

---

## 7. Umsetzung in Etappen

| Etappe | Inhalt | Ziel |
|---|---|---|
| **1. Fundament** | Migration, Zugriffsregeln, Öffnungszeiten, Tests mit echten Konten in 1t | Sicher, bevor es schön ist |
| **2. Der Chat** | Vollbild-Ansicht, Senden, Realtime, Ungelesen-Zahl, Navigation | Fühlt sich wie ein echter Chat an |
| **3. Spaß** | Reaktionen, Wisch-Antwort, Namensfarben, Nachtansicht | Der „cool“-Faktor |
| **4. HÜ-Hilfe** | HÜ-Knopf, Frage-Karte, „Hat geholfen!“, Hinweis in der HÜ | Der Lernnutzen |
| **5. Aufsicht** | Ausblenden, Melden, Pause, Stummschalten | Deine Werkzeuge |
| **6. Feinschliff** | Sticker, Push bei Antworten, Prüfung am echten iPhone | Fertig für die Klasse |

Grobe Größe: 4–6 Arbeitstage. Vor jeder Etappe ein Rückkehrpunkt (`git tag -a stand-…`).

---

## 8. Einführung in der Klasse

1. **Chatregeln gemeinsam erarbeiten** (eine DGB-Stunde). Die Regeln stehen danach im Chat unter „i“.
2. **Elternbrief:** was der Chat ist, Öffnungszeiten, dass die LP mitliest, dass Eltern nicht mitschreiben. Vorher **Direktion informieren**.
3. **Probephase 4 Wochen**, danach gemeinsame Rückschau mit der Klasse: Was läuft gut, was ändern wir?
4. **Forschung:** Freigabe für die 1b erst nach Erhebung 1. Datum der Freigabe festhalten.

---

## 9. Offene Entscheidungen (für Manuel)

1. Öffnungszeiten: 7–19 Uhr passend? Auch in den Ferien zu?
2. Schreibt die LP im Chat sichtbar mit, oder liest sie nur?
3. Sticker: eigene Bilder (Aufwand) oder vorerst nur Emojis?
4. Stimmt der Termin „nach Erhebung 1“ für die 1b?
