// CERBERUS-X Deterministic Entity Extractor
window.CerberusX = window.CerberusX || {};

window.CerberusX.Entities = (() => {
  const STOP_PHRASES = new Set([
    "The", "This", "That", "Section", "Published", "Summary", "Note", "Total",
    "Municipal", "Official", "Release", "Date", "Subject", "Pending", "Items",
    "Final", "Status", "Report", "Urgent", "Share", "Notice", "Effective"
  ]);

  function extractEntitiesFromText(text) {
    if (!text) return [];
    const found = new Set();

    // Multi-word capitalized proper entities (e.g., "Project Meridian", "Apex Rail Corp")
    const properRegex = /\b([A-Z][a-zA-Z0-9-]+(?:\s+(?:of|for|and|&)?\s*[A-Z][a-zA-Z0-9-]+){1,4})\b/g;
    let m;
    while ((m = properRegex.exec(text)) !== null) {
      const phrase = m[1].trim();
      const firstWord = phrase.split(/\s+/)[0];
      if (!STOP_PHRASES.has(phrase) && !STOP_PHRASES.has(firstWord) && phrase.length > 3) {
        found.add(phrase);
      }
    }

    // Identifiers like #8841, ORD-2026-45, WLK-09
    const idRegex = /\b([A-Z]{2,6}-\d{2,5}(?:-\d{1,4})?)\b/g;
    while ((m = idRegex.exec(text)) !== null) {
      found.add(m[1]);
    }

    return Array.from(found).slice(0, 18);
  }

  return { extractEntitiesFromText };
})();
