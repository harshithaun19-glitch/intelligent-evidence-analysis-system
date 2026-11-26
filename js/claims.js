// CERBERUS-X Deterministic Claim Extraction Pipeline
window.CerberusX = window.CerberusX || {};

window.CerberusX.Claims = (() => {
  const FACTUAL_VERBS = /\b(completed|capped|disbursed|achieved|totaled|totals|graduated|tested|recorded|issued|operated|maintained|qualify|eligible|struck|dropped|reduced)\b/i;

  function classifyClaimType(sentence) {
    if (/\$\s?\d+|\d+(?:\.\d+)?\s?(?:million|billion|%|ppb|km|mm|M\b)/i.test(sentence)) return "numerical";
    if (/\b(?:19|20)\d{2}\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}/i.test(sentence)) return "date";
    if (/\b(?:District|Station|Park|Harbor|Hospital|University|Institute)\b/i.test(sentence)) return "location";
    if (/\b(?:completed|pending|active|operational|verified|unverified|zero)\b/i.test(sentence)) return "status";
    return "factual";
  }

  function extractClaimsFromDocument(doc) {
    if (!doc || doc.extraction_status !== "success" || !doc.content) return [];
    // Never extract claims from adversarial override blocks
    const sanitized = window.CerberusX.Adversarial
      ? window.CerberusX.Adversarial.stripDirectives(doc.content)
      : doc.content;

    const rawSentences = sanitized
      .replace(/\n+/g, ". ")
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 24 && s.length <= 280);

    const extracted = [];
    for (const s of rawSentences) {
      if (FACTUAL_VERBS.test(s) || /\$\s?\d+|\b20\d{2}\b|\d+%/.test(s)) {
        const entities = window.CerberusX.Entities
          ? window.CerberusX.Entities.extractEntitiesFromText(s)
          : [];
        extracted.push({
          id: `CLM-AUTO-${doc.id}-${extracted.length + 1}`,
          investigation_id: doc.investigation_id,
          document_id: doc.id,
          text: s,
          claim_type: classifyClaimType(s),
          entities,
          verdict: "INSUFFICIENT_EVIDENCE",
          dataset_origin: doc.dataset_origin || "Auto-Extracted",
          reasoning: "Extracted deterministically; awaiting cross-document retrieval and conflict check."
        });
      }
      if (extracted.length >= 6) break;
    }
    return extracted;
  }

  return { extractClaimsFromDocument, classifyClaimType };
})();
