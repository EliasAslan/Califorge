# Califorge: Änderungen

Jede Version hat einen Abschnitt `## X.Y.Z` mit dem Datum darunter (`_TT.MM.JJJJ_`), das Neueste
oben. Was auf `main` landet, ist nach ein paar Minuten live (Vercel). Die Versionsnummer steht auch in
`package.json`. Große Umbauten erhöhen die erste Zahl, neue Funktionen die zweite, Korrekturen die dritte.

## 2.8.6

_02.01.2027_

- **Bessere Trainingstage-Auswahl im Onboarding:** Volle Breite statt gedrängter Leiste, 1-Tipp-Presets (`3× M·W·F`, `4× Upper/Lower`, `5× Push/Pull/Legs`), klare Häkchen-Zustände und Live-Vorschau des Splits. Auch 1-, 6- und 7-Tage-Pläne werden jetzt exakt übernommen statt still auf 3 Tage zurückzufallen.
- **Coach- & Algorithmus-Korrekturen:** Live-Zielanpassungen im Training verschieben sich nach erledigten Sätzen nicht mehr um einen Index; „Pain“- und „Failed“-Tags lösen zuverlässig Schutz-Hinweise aus; Pausen-Empfehlungen aus Plateaus/Testwochen werden übernommen; widersprüchliche Texte bei „zu schwer“/Gelenk-Warnung sind behoben; und die Live-Endzeit („Done by“) stimmt jetzt mit kurzen Budgets und angepassten Pausen überein.

## 2.8.5

_02.01.2027_

- **Skalierung für eigene & personalisierte Programme behoben:** Personalisierte Programme aus dem Onboarding sowie eigene Routinen skalieren bei 45, 60, 75 und 90 Minuten jetzt sauber mit passenden Kategorie-Ergänzungen und Zusatzsätzen hoch, statt bei ~40 Minuten hängen zu bleiben.

## 2.8.4

_02.01.2027_

- **Präziserer Zeit- & Trainingsplaner:** Wenn du 30, 45 oder 60 Minuten angibst, landet dein geplantes Training inklusive Warm-up und Cooldown jetzt zuverlässig direkt im gewählten Zeitfenster (innerhalb von 0–2 Minuten statt 7–10 Minuten zu kurz) und nutzt freie Minuten sinnvoll für volle Sätze oder passende Ergänzungen.
- **Sinnvollere Übungsauswahl bei wenig Zeit:** Skill-Blöcke wie Handstand skalieren auf kurzen Einheiten proportional statt den Großteil der Zeit zu schlucken; Prioritätsübungen (z. B. HSPU, Planche, Beinübungen am Legs-+-Core-Tag) werden nicht mehr für kürzere Nebenübungen übersprungen.
- **Konsistente Timer & Geräte-Ersatz:** Angepasste Block-Zeiten und kompakte Pausen auf kurzen Einheiten werden direkt in die Übersicht und das laufende Training übernommen; bei eingeschränktem Equipment wählt der Planer unterschiedliche Ersatzübungen statt mehrere Slots zusammenfallen zu lassen.

## 2.8.3

_01.01.2027_

- **Typografische Effort-Skala:** Die Effort-Auswahl im aktiven Training ist jetzt eine ruhige, kartenlose Zahlenreihe (`7  8  9  10` bzw. RIR) mit feiner Ziel-Markierung, gleitendem Akzent-Indikator und klarer Klartext-Anzeige links (`Smooth`, `Solid`, `Hard`, `Max`).
- **Spürbareres taktiles Feedback:** Ultrakurze mechanische Klicks für Scrollrad und Auswahl, vorab aktivierter AudioContext ohne Verzögerung und sofortige 55 ms-Druckreaktion mit sanftem Rückfedern.

## 2.8.2

_01.01.2027_

- **Wochentage direkt im Onboarding wählen:** Statt nur einer Tagesanzahl tippst du im Onboarding direkt die Wochentage (Mo–So) an, an denen du Zeit hast – alle anderen bleiben automatisch frei.
- **Präziserer Hold-Timer & größere Übungs-Icons:** Der Halte-Timer nutzt jetzt eine flüssige 60/120fps-Zielzonen-Leiste, wechselt bei erreichtem Ziel sauber auf Grün und bekommt eine symmetrische „Stop & log“-Steuerung. Übungs-Silhouetten im Workout-Header sind deutlich größer und besser erkennbar.
- **Ruhigere `−`/`+`-Tasten & neuer Effort-Regler:** Die `−`/`+`-Stepper sind jetzt dezent und rahmenlos; die Effort-Auswahl sitzt in einer klaren Segment-Leiste mit gleitendem Aktiv-Indikator und dezentem Zielpunkt.

## 2.8.1

_01.01.2027_

- **Flüssigeres Zahlen- & Gewicht-Scrollrad:** Das Scrollrad für Wiederholungen, Haltezeiten, Zusatzgewicht und Körpergewicht nutzt jetzt flüssige, GPU-kompositierte Tiefenskalierung statt ruckeliger Schriftgrößen-Sprünge, unterstützt direktes Ziehen per Maus und präzises Einzelschritt-Mausrad sowie neue `−`/`+`-Feintasten neben der großen Anzeige.

## 2.8.0

_01.01.2027_

- **Ruhiges Bento-Layout für Progress:** Die Fortschrittsseite ist jetzt klar in drei ruhige Bereiche gegliedert – Trainingslast & nächster Fokus oben, drei kompakte Kennzahlen (Streak, Rekorde, Gewicht) in der Mitte sowie Muskelkarte & Skill-Tracks unten.
- **Kontextuelle Sheets statt Seiten-Labyrinth:** Wochen-Details, 16-Wochen-Aktivitätskalender, persönliche Rekorde und das Körpergewicht-Log öffnen direkt als flüssige Bottom-Sheets, ohne den Kontext zu verlassen.
- **Entschlackte Charts & klare Hinweise:** Das 8-Wochen-Diagramm verzichtet auf visuelle Unruhe und morpht flüssig zwischen Sätzen und Zeit; die Coaching-Hinweise zeigen maximal zwei verständliche nächste Schritte statt Fachjargon.

## 2.7.0

_01.01.2027_

- **Coach-geführtes Onboarding:** Dein erstes 8-Wochen-Programm entsteht im lockeren Chat mit dem Coach – inklusive Mehrfachauswahl für Skills, Muskelgruppen und Gelenkschutz, 1-Tipp-Rückgängig und der Option, direkt ein zweites Programm für Phase 2 in deiner Bibliothek anzulegen.
- **Schwebende 4-Tab-Leiste & Einstellungen oben rechts:** Home, Plan, Progress und History sitzen in einem kompakten, gefrosteten Dock mit gleitendem Aktiv-Indikator und Tipp-zum-Hochscrollen; Einstellungen sind über das Zahnrad oben rechts erreichbar.
- **Überarbeitete Hold- & Pausen-Timer:** Bei Halteübungen wird die große Zahl in der Mitte selbst zur Live-Stoppuhr mit Fortschrittsbalken und einem klaren „Stop & log“-Knopf. Der Pausen-Timer sitzt zentriert mit „-30s/+30s“ direkt unter der Uhr, und die laufende Trainingszeit zeigt einen ruhigen Live-Punkt statt des missverständlichen Pause-Symbols.
- **Klügere, ruhigere Progression:** Der Algorithmus wartet vor Stufen- oder Gewichtssprüngen auf zwei konstante Einheiten, bleibt nach einem einzelnen schwächeren Tag gelassen, schützt Deload-Wochen und begründet Anpassungen nachvollziehbar.
- **Ruhigere Hierarchie & klare Phasenfarben:** Überflüssige Rahmen und Schichten wurden entfernt, damit die Hauptaktion pro Bildschirm klar führt. Build, Deload (Schieferblau) und Test (Salbeigrün) sind bei jedem Farb-Akzent klar unterscheidbar.
- **Geführtes Warm-up mit Inline-Timern:** Zeitbasierte Aufwärm-Übungen laufen jetzt direkt als Countdown in der Zeile und haken sich bei Ablauf automatisch ab; die aktive Übung zeigt ihren Form-Hinweis direkt an.
- **Sauberes Scrollverhalten überall:** Weiche obere und untere Scroll-Übergänge erscheinen nur beim Scrollen, die Listenansicht springt automatisch zur aktiven Übung, die geführte Ansicht startet bei Übungswechsel oben und Sheets kapseln Overscroll sauber ab.

## 2.6.1

_19.12.2026_

- **Überall Califorge:** Restliche `APEX`-Namen, Icons, CSS-Klassen und Meldungen auf Califorge umgestellt; bestehende Daten im Browser bleiben erhalten.
- **Sicherere Backups & Zurücksetzen:** Datums-, ID- und Satz-Prüfung vor dem Import, ältere Backups ohne Routinen funktionieren wieder, ungültige Daten stürzen beim Zusammenführen nicht ab. Löschen läuft in einer Transaktion; fehlgeschlagene Wiederherstellungen rollen lokale Einstellungen zurück; ein laufendes Training bleibt erhalten.
- **Training & Datum korrigiert:** Schutz gegen Doppeltipps und verlorene Sätze über eine synchrone Ref; abgebrochene Trainings schreiben sich nicht mehr zurück; gespeicherte Einheiten zählen zum Starttag.
- **Besseres Feedback & Barrierefreiheit:** Fehlermeldungen beim Speichern, Bestätigung vor dem Ersetzen aller Daten, Hinweis bei neuer Trainingswoche, kontrastreicheres Gelb im hellen Design, sichtbare Fokus-Rahmen, größere Beschriftungen (12 px statt 10 px), Pfeiltasten-Navigation und `prefers-reduced-motion` für Konfetti.
- **Versionsverlauf in den Einstellungen:** Neue Seite „Version history“ mit allen bisherigen Updates und Filter nach Major, Features und Fixes.

## 2.6.0

_16.12.2026_

- **Aktives Training ohne Karten:** Das laufende Training nutzt jetzt eine ruhige, kartenlose Fläche im warmen Graphit-Ton von Home – mit deiner gewählten Akzentfarbe für Hauptaktion, Fortschritt und aktive Sätze.
- **Ein-Tipp-Logging & ruhigere Bedienung:** Zielwerte lassen sich direkt mit einem Tipp abschließen („Complete set · X“), Minus/Plus springen sauber abwärts bzw. aufwärts ohne Layout-Sprung, und die Anstrengung (Effort) sitzt kompakt in einer Zeile im Daumenbereich.
- **Pausenbildschirm verbessert:** Während der Pause kannst du Notizen/Gefühl („Note & feel“) und Zusatzgewicht anpassen, ohne den Timer abzubrechen; „Up Next“ und alle Tasten sitzen griffbereit unten.
- **Übersicht entschlackt:** Der Wechsel zwischen Guided und Übersicht liegt direkt oben links; die Übersicht zeigt klare, luftige Zeilen statt einer dichten Tabelle und zeigt aktives Zusatzgewicht direkt an.
- **Schutz & Feinschliff:** Vorzeitiges Beenden fragt jetzt nach, wenn noch Sätze offen sind; das Zahlenrad bricht beim Tippen auf den Hintergrund ab, rundet ungerade Haltezeiten (z. B. 6 s) nicht mehr ab, und das Optionsmenü schließt mit Escape.

## 2.5.0

_14.12.2026_

- **Persönlicher Coach:** Der Coach lernt dich aus deinen eigenen Trainings kennen. Er erkennt, wie
  schnell du dich bei jeder Übung steigerst, wie stark deine Leistung über die Sätze abfällt, wie
  anstrengend sich deine Sätze anfühlen und wann du festhängst, und passt Ziele, Gewicht, Pause und
  Stufe daran an.
- **Coach reagiert live:** Nach jedem Satz passt der Coach die restlichen Sätze an. Zu schwer gewesen?
  Weniger Wiederholungen und längere Pause. Zu leicht? Höhere Ziele oder mehr Gewicht. Bei
  Handgelenk-, Ellbogen- oder Schulterbeschwerden schlägt er eine leichtere Stufe vor.
- **Mit einem Tipp übernehmen:** „Apply“ trägt die Vorschläge des Coachs in die offenen Sätze ein.
  Eine Pause, die dauerhaft zu dir passt, merkt sich die App fürs nächste Training.
- **Warum?** Der Coach zeigt kurz, worauf sein Vorschlag beruht, zum Beispiel „You progress fast here“.
- **Nach dem Training:** Neue Frage „How did it feel?“ (zu leicht, genau richtig, zu schwer) und eine
  Übersicht „Coach · next time“ mit neuen Bestwerten und dem Plan fürs nächste Mal.

## 2.4.0

_14.12.2026_

- **Übung hinzufügen neu:** Das Fenster zeigt Bilder und Zielvorgaben zu jeder Übung, Filter nach
  Kategorie und deine zuletzt trainierten Übungen. Du wählst, ob die Übung direkt als Nächstes oder am
  Ende kommt, und wie viele Sätze sie bekommt. Eine kurze Meldung bestätigt das Hinzufügen.
- **Übung finden:** Die Suche verzeiht Schreibweisen („pullup“, „Pull-Up“) und versteht deutsche
  Wörter („Klimmzug“, „Liegestütz“, „Bauch“), Muskeln und Geräte. Passende Namen stehen oben. Das gilt
  auch im Routine-Builder.
- **Übung tauschen:** Beim Tauschen schlägt die App zuerst Übungen mit dem gleichen Bewegungsmuster vor.
- **Bearbeitungsmodus der Übersicht:** Er heißt jetzt „Workout bearbeiten“, lässt sich direkt in der
  Übersicht über „Edit“ öffnen und mit „Done“ schließen. Pro Übung gibt es Hoch/Runter, Tauschen und
  Entfernen (mit Rückfrage, wenn schon Sätze geloggt sind). Lange Übungsnamen werden nicht mehr
  abgeschnitten.
- Unter der Übersicht gibt es einen Knopf „Add exercise“.
- **Behoben:** Wenn alle Sätze der aktuellen Übung erledigt waren, ließ sich keine neue Übung
  hinzufügen. Der Hinweis zum Tauschen erscheint nicht mehr beim Hinzufügen.
- Kleine Design-Details: Phasen im Trainingslast-Diagramm stehen ausgeschrieben unter ihren Wochen,
  „Push/pull ratio“ ist sauber beschriftet, der Titel im Routine-Builder bricht nicht mehr um.

## 2.3.0

_09.12.2026_

- **Trainings löschen:** Ein Training lässt sich im Verlauf öffnen und mit Rückfrage löschen. Der
  Fortschritt rechnet danach ohne dieses Training weiter.
- **Routine-Builder:** Die Seite zum Bauen eigener Workouts ist aufgeräumt, mit gespeicherten
  Routinen oben und der Übungsbibliothek mit Suche darunter. Löschen fragt vorher nach.
- **Sichere Rückfragen:** Neuen 8-Wochen-Zyklus starten, Backup einspielen und alle Daten löschen
  fragen jetzt in einem eigenen Fenster nach, bevor etwas passiert.
- Die Übungsbilder bekommen eine leichte Atem-Animation und Schattierung, die Muskelkarte ist neu
  gezeichnet.
- Die Fehlerseite (404) hat ein klareres Layout mit Knopf zurück.

## 2.2.0

_09.12.2026_

- **Neue Übungsbilder:** Jede Übung hat ein eigenes Piktogramm im Silhouetten-Stil.
- **Mehr Fortschritt:** Neue Widgets für Anwesenheit der letzten 14 Wochen (Heatmap), Trainingslast,
  Körpergewicht als Flächendiagramm, Muskelbalance und eine Muskelkarte des Körpers.
- Detailseiten für Woche, Phase, Rekorde, Skill-Tree, Gewohnheiten und Gewicht überarbeitet.
- Übungen lassen sich jetzt auch direkt über ihre Adresse öffnen.
- Trainingslogik erweitert und mit mehr automatischen Tests abgesichert, unter anderem gegen doppelte
  Übungen in der Bibliothek.

## 2.1.0

_08.12.2026_

- **Eigene Progressions-Übungen:** Front Lever, Planche, Handstand, HSPU und L-Sit haben jetzt
  getrennte Stufen als eigene Übungen. Beim Wechseln zeigt die App die ganze Progressions-Familie.
- **Skill-Tree und Rekorde** neu gestaltet, mit Rangliste der besten Leistungen.
- **Vibration einstellbar:** In den Einstellungen wählst du die Stärke der Vibration oder schaltest
  sie aus, mit Vorschau beim Antippen.
- Die Zahlenauswahl reagiert mit feinerem Feedback.

## 2.0.1

_07.12.2026_

- Im Workout-Fokus stehen keine doppelten Angaben mehr.

## 2.0.0

_07.12.2026_

- **Neues Design:** Ruhiges Graphit als dunkles Design und ein neutrales helles Design. Tab-Leiste,
  Einstellungen (als gruppierte Listen) und Fortschritts-Widgets sehen jetzt einheitlich aus.
- **Startseite neu gebaut:** Die Session-Karte zeigt Dauer und «Fertig um» und teilt die Zeit in
  Aufwärmen, Workout und Cooldown. Wählbar sind 15, 30, 45 oder 60 Minuten.
- **Workout:** Satz-Punkte im geführten Modus, eine Satz-Tabelle in der Übersicht und die
  Zahlenauswahl mit ausgerichteter Markierung.
- **Persönliches Tempo:** Die App lernt aus der Zeit zwischen deinen Sätzen, wie lange jede Übung
  bei dir dauert. Die gewählte Zeit deckt Aufwärmen, Workout und Cooldown ab, «Fertig um» rechnet
  live mit den offenen Sätzen.
- **Bessere Wiederholungs-Empfehlung** (doppelte Progression pro Stufe). Rekorde zählen erst die
  Last, dann die Wiederholungen.
- Korrigiert: Aufwärmen wurde als erledigt angezeigt, «Last 0» bei Skill-Blöcken, Startwert beim
  Halte-Rad.
- Neues README mit Bildern.

## 1.6.1

_09.11.2026_

- Eine Test-Erinnerung unterdrückt nicht mehr die geplante Erinnerung des Tages.
- Zurücksetzen der Daten löscht auch den Erinnerungs-Status.
- Das Layout des Übungstitels ist wieder wie vorher, nachdem eine Änderung daran nicht gefallen hat.

## 1.6.0

_09.11.2026_

- **Trainings-Erinnerungen:** Benachrichtigung vor geplanten Sessions, mit wählbarer Uhrzeit und
  Ton-Vorschau.
- **Pausen-Töne wählbar:** Eigene Töne für den Countdown am Ende der Pause.
- Workout-Menü und Erholungs-Karte verfeinert.

## 1.5.1

_08.11.2026_

- Die großen Übungsbilder im Workout haben mehr Platz, der Übungstitel liegt sauber darüber.

## 1.5.0

_08.11.2026_

- **Workout passt sich an:** Die Planung berücksichtigt deine Ausrüstung und schlägt passende
  Alternativen vor.
- **Persönliche Zeiten:** Die Dauer der Übungen richtet sich nach dir. Zeit, in der die App nicht
  offen war, zählt nicht mit.
- **Session live bearbeiten:** Übungen anhängen, umsortieren und Sätze im Umsortieren-Modus ändern.
  Die Pause lässt sich in der Übersicht direkt anpassen.
- **Übungsbilder in Kategorie-Farben.**
- **Fortschritt neu:** Layouts je Programm, eigene Widgets für Trainingszeit und Anwesenheit, ein
  Tipp auf ein Widget öffnet die Details.
- Einstellungen auf dem Handy leichter zu bedienen (größere Tippflächen).

## 1.4.0

_07.11.2026_

- **Körpergewicht:** Gewicht nach dem Training oder jederzeit eintragen, mit eigener Verlaufs-Seite
  und Widget. Das Profilgewicht bleibt automatisch aktuell, und Backups enthalten die Einträge.
- **Neuer Zyklus nach Woche 8:** Danach startet ein frischer Zyklus. Fortschritt, Muskel-Volumen und
  Wochenkalender zeigen nur den aktuellen Zyklus.
- **Fortschritt kompakt:** Alle Kacheln passen in ein Raster, das Layout lässt sich selbst anordnen.
- Jede Session merkt sich, mit welchem Programm sie gestartet wurde.

## 1.3.0

_07.11.2026_

- **Übungen im Workout tauschen,** ohne dass der Verlauf durcheinander kommt. Neu: Stuhl-Dips als
  Alternative zu Ring-Dips.
- **Aufwärmen, Cooldown und Erholung** als einklappbare Checklisten.
- Der Bildschirm bleibt während des Workouts an.
- **Pausen-Countdown** mit lauter werdenden Tönen in den letzten fünf Sekunden und einem Abschluss-Ton.
- Die Satz-Balken lassen sich antippen. Leichtere und schwerere Varianten sind schneller erreichbar.
- Trainingsplan und Wochenansicht neu angeordnet.

## 1.2.1

_02.11.2026_

- Workout verlassen fragt jetzt im App-eigenen Fenster nach. Die Zusammenfassung zeigt einen Hinweis,
  wenn keine Sätze erfasst wurden.
- Weichere Übergänge zwischen den Seiten.

## 1.2.0

_01.11.2026_

- **Eigene Workouts:** Workouts selbst zusammenstellen und speichern. Sie erscheinen auf der
  Startseite als Alternative.
- **Bewegung, Töne und Vibration:** Workout-Aktionen geben Rückmeldung mit Animation, Ton und
  Vibration, getrennt einstellbar. Bei «Bewegung reduzieren» bleibt es ruhig.

## 1.1.0

_01.11.2026_

- **Workout-Session neu gestaltet:** Konsole mit neuem Pausen-Timer, Navigation zwischen Übungen und
  eine Listen-Ansicht als zweites Layout.
- **Zahlenauswahl:** Wiederholungen und Gewicht über ein Zahlenrad, auch für große Handys, mit
  direkter Eingabe als Alternative. Fehlende Werte werden vor dem Abschließen nachgefragt.
- Größere, höher liegende Navigation unten.
- Fortschritts-Übersicht vereinfacht.
- Korrigiert: Absturz der Workout-Seite, fehlender Import auf der Startseite und ein Fehler im
  Offline-Speicher.

## 1.0.0

_31.10.2026_

- **Erste Version** von Califorge: Calisthenics-Trainingsprogramm mit Workouts, Fortschritt und
  Verlauf, als App installierbar.
