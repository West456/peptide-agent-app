# 🚀 Mistral & Felo AI Peptide Agent & Database

Ein intelligentes **Peptid-Scraper Agent & Datenbank System** mit **Mistral AI Schwarz/Orange UI** und integrierter **Felo AI Web Fetch & Smart Search Engine**.

![Mistral & Felo AI Peptide Agent Dashboard](https://raw.githubusercontent.com/west456/peptide-agent-app/main/assets/preview.jpg)

## 🌟 Hauptmerkmale

- 🎨 **Mistral AI Design**: Obsidian Schwarz (`#0B0B0E`) mit strahlenden Flame-Orange (`#FF7000`) Akzenten und Cyan Felo-Glows.
- ⚡ **Felo AI Web Fetch**: Liest komplette Webseiten (z. B. Wikipedia, PubChem, UniProt) aus und speichert alle extrahierten Peptide mit 1 Klick in der Datenbank.
- 💊 **Automatische Extraktion von Anwendungsgebiet & Dosierung**: Erkennt Indikationen (Wundheilung, GLP-1, Nootropika, Anti-Aging) und Verabreichungsformen (`mcg`, `mg`, `subkutan`, `intranasal`).
- 🧬 **KI Sequenz-Analysator**: Automatische Berechnung von Molekulargewicht ($MW$), isoelektrischem Punkt ($pI$), Netto-Ladung bei pH 7.4 und Hydrophobizität ($GRAVY$).
- 🧠 **Felo Mindmap Visualizer**: Erstellt interaktive Knotenbäume aller Peptide nach Kategorien.
- 📥 **Exporte**: Download im Format **JSON**, **CSV** und **FASTA**.

---

## 💻 Schnellstart

### 1. Repository klonen & installieren

```bash
git clone https://github.com/west456/peptide-agent-app.git
cd peptide-agent-app
npm install
```

### 2. Server starten

```bash
npm start
```

Öffne anschließend **http://localhost:3000** im Browser.

---

## 🛠️ API Routen

- `GET /api/peptides` – Alle Peptide in der Datenbank abrufen / filtern.
- `POST /api/peptides` – Neues Peptid manuell hinzufügen.
- `POST /api/scrape` – Eine Webseite mit dem Standard-Scraper auslesen.
- `POST /api/felo/fetch-page` – Komplette Webseite mit Felo AI lesen & automatisch importieren.
- `POST /api/felo/search` – 1-Klick Felo KI Suche nach Peptidnamen.
- `POST /api/felo/mindmap` – Felo Mindmap-Baumstruktur generieren.
- `GET /api/export?format=json|csv|fasta` – Datenbank exportieren.

---

## 📄 Lizenz

MIT License &copy; 2026 west456
