# Califorge

## Changelog bei jedem Update

Jede Änderung, die auf `main` geht (und damit über Vercel live wird), bekommt einen neuen Eintrag
ganz oben in `CHANGELOG.md`, im selben Commit oder PR:

- Überschrift `## X.Y.Z`, darunter das Datum als `_TT.MM.JJJJ_`, dann Stichpunkte auf Deutsch,
  aus Sicht der Nutzerin bzw. des Nutzers (was ist neu, was ist besser, was ist behoben).
- Großer Umbau: erste Zahl hoch. Neue Funktion: zweite Zahl. Nur Korrekturen: dritte Zahl.
- Die gleiche Versionsnummer in `package.json` (und `package-lock.json`) eintragen.
