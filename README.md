# session-chime

Ein Mod für Claude Code: Er spielt einen Ton, sobald eine Session fertig ist oder auf eine Antwort von dir wartet. So merkst du es auch dann, wenn du gerade in einer anderen Session oder einem anderen Programm arbeitest.

Läuft auf macOS; die Töne spielt `afplay`. Gebaut und getestet mit Claude Code 2.1.330. Deutlich ältere Versionen (etwa 2.1.161) kennen Mods dieser Art noch nicht: Sie zeigen den Mod als „failed to load“ und spielen keinen Ton.

## Installieren

An der Eingabe einer Terminal-Session von Claude Code:

```text
/plugin install session-chime --marketplace brickkk/claude-notify
```

Aus der Shell:

```bash
claude plugin install session-chime --marketplace brickkk/claude-notify
```

Claude Code fragt zuerst, ob es den Marketplace hinzufügen soll (`y`), und dann, wo der Mod gelten soll; Enter wählt „für alle Projekte“.

In der Desktop-App, wo `/plugin` nicht läuft: auf das + neben dem Eingabefeld klicken, dann „Plugins“, „Add marketplace“ mit `brickkk/claude-notify`, dann „Add plugin“.

Sessions, die danach starten, laden den Mod von selbst. In einer schon laufenden Session genügt einmal `/reload-plugins`.

## Wann es klingt

| Ton | Klang | Auslöser |
| --- | --- | --- |
| fertig | zwei aufsteigende Töne | Ein Turn der Session endet, auch nach einem Fehler. |
| Rückfrage | derselbe hohe Ton zweimal | Eine Freigabe, eine Auswahlfrage oder ein Plan wartet seit etwa sechs Sekunden auf dich, ein MCP-Server fragt nach einer Eingabe, oder der Turn endet mit einer Frage. |

Still bleibt es, wenn

- du den Turn selbst abbrichst,
- ein Subagent fertig wird (er meldet sich bei seiner Session, nicht bei dir),
- die Session nur pausiert, weil eigene Hintergrund-Agenten oder Workflows noch laufen; der Ton kommt, wenn sie danach ihr Ergebnis meldet,
- du eine Freigabe oder Frage innerhalb von etwa sechs Sekunden beantwortest.

## Befehle

| Befehl | Wirkung |
| --- | --- |
| `/chime` | zeigt, ob die Töne an sind |
| `/chime test` | spielt beide Töne vor |
| `/chime aus` | stellt die Töne in allen Sessions ab |
| `/chime an` | stellt sie wieder an |

## Optionen

Die Werte stehen in `~/.claude/settings.json` unter `pluginConfigs`:

```json
{
  "pluginConfigs": {
    "session-chime@session-chime": {
      "options": { "volume": 1.5, "min_seconds": 10 }
    }
  }
}
```

| Option | Standard | Bedeutung |
| --- | --- | --- |
| `volume` | `1` | Lautstärke von 0 bis 4 |
| `min_seconds` | `0` | Ein Turn, der kürzer lief, endet ohne Ton. |
| `ask_chime` | `waiting` | `waiting`: Rückfrage-Ton erst nach etwa sechs Sekunden ohne Antwort. `immediately`: sofort, wenn die Freigabe oder Frage erscheint. |
| `chime_while_agents_run` | `false` | `true`: der Fertig-Ton kommt auch dann, wenn die Session nur auf eigene Hintergrund-Agenten wartet. |

Eine geänderte Option gilt spätestens in Sessions, die danach starten. Ein Wert außerhalb des Bereichs wird auf den nächsten gültigen gesetzt.

## Eigene Töne

Die Töne liegen als `sounds/done.wav` und `sounds/question.wav` im Mod. Für eigene Töne klonst du dieses Repository, ersetzt die beiden Dateien durch WAV-Dateien gleichen Namens und installierst den Mod aus deinem Ordner:

```bash
claude plugin install session-chime --marketplace /pfad/zu/deinem/ordner
```

`python3 sounds/make.py` erzeugt die mitgelieferten Töne neu; Tonhöhen und Längen stehen am Ende des Skripts.

## Entwickeln

Im Ordner des Mods:

```bash
claude plugin validate .
```

```bash
claude plugin test .
```

## Entfernen

```bash
claude plugin uninstall session-chime@session-chime
```
