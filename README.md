# CERBERUS-X — Multimodal Evidence Intelligence & Conflict-Aware Reasoning Platform

## Overview
CERBERUS-X is an interactive, browser-native forensic evidence investigation platform built with pure **HTML5, CSS3, and modular Vanilla ES6+ JavaScript** (no frontend frameworks, no paid APIs, and no exposed API keys).

## Architecture & Reasoning Pipeline
```
Document Ingestion → Content Extraction (PDF.js / Tesseract.js / SheetJS / Mammoth.js / Native CSV & Text)
→ Adversarial Shield Scan (Untrusted Data Quarantine)
→ Claim & Entity Extraction
→ Passage Indexing & Top-K Retrieval (Deterministic Lexical/Entity RAG Prototype)
→ Cross-Document Conflict Detection (Date, Numerical, Entity, Location, Status, Factual)
→ Evidence DNA (Observed Facts vs. Heuristic Indicators)
→ Explainable Verdicts & Evidence Blind Spot Detector
→ Printable Forensic Report & JSON Export
```

### Honest Prototype Boundaries
- Retrieval (`js/retrieval.js`) uses deterministic token-overlap scoring designed so dense vector retrieval (e.g., DPR) or neural RAG models can be plugged in later via a backend endpoint.
- Image & PDF extraction use browser-side `PDF.js`, `Tesseract.js`, `SheetJS`, and `Mammoth.js` with graceful fallback messaging when offline.
- Single-file browser ingestion is capped at **15 MB** (`MAX_RECOMMENDED_BYTES`) to prevent main-thread memory exhaustion.
- Adversarial Shield detects prompt injections, hidden directives, invisible Unicode steganography, and metadata timestamp anomalies; pixel-level deepfake detection is explicitly noted as requiring a dedicated vision forensics model.

## Running Locally
You can open `index.html` directly in a modern browser (offline fallback bundle activates automatically if `fetch()` is blocked by `file://`), or serve the folder over any static HTTP server to load `data/*.json` via `fetch`:
- Python: `python -m http.server 8080`
- Node: `npx serve .`
