// CERBERUS-X Evidence DNA — Explainable Source Provenance & Heuristic Indicators
window.CerberusX = window.CerberusX || {};

window.CerberusX.Reliability = (() => {
  function getSourcesForInvestigation(investigationId, state) {
    const invDocs = state.documents.filter((d) => d.investigation_id === investigationId);
    const sourceIds = new Set(invDocs.map((d) => d.source_id));
    const attacks = (state.attacks || []).filter((a) => a.investigation_id === investigationId);
    const conflicts = (state.conflicts || []).filter((c) => c.investigation_id === investigationId);

    return Array.from(sourceIds).map((sid) => {
      const existing = state.sources.find((s) => s.id === sid);
      const docsForSrc = invDocs.filter((d) => d.source_id === sid);
      const srcAttacks = attacks.filter((a) => docsForSrc.some((d) => d.id === a.document_id));
      const srcConflicts = conflicts.filter((c) =>
        docsForSrc.some((d) => d.id === c.claim_a?.document_id || d.id === c.claim_b?.document_id)
      );

      if (existing) {
        return {
          ...existing,
          documents_in_case: docsForSrc,
          active_attacks_count: srcAttacks.length,
          active_conflicts_count: srcConflicts.length
        };
      }

      const hasPubDate = docsForSrc.some((d) => Boolean(d.published_at));
      const hasHash = docsForSrc.some((d) => Boolean(d.metadata?.hash_sha256_prefix));
      const provScore = (hasPubDate ? 45 : 20) + (hasHash ? 30 : 10) + (srcAttacks.length ? 0 : 15);
      return {
        id: sid,
        name: docsForSrc[0]?.title || sid,
        category: "User-Provided Source",
        observed_facts: {
          published_dates_present: hasPubDate,
          cryptographic_hash_logged: hasHash,
          author_attribution: docsForSrc[0]?.metadata?.author || "Unverified Upload",
          corroborated_claims_count: 0,
          contradicted_claims_count: srcConflicts.length,
          metadata_anomalies: srcAttacks.length
        },
        heuristic_indicators: {
          provenance_completeness: Math.min(100, provScore),
          internal_consistency: srcAttacks.length ? 40 : 75,
          independent_corroboration: 20,
          tampering_risk: srcAttacks.length ? "HIGH (Alert Flagged)" : "LOW"
        },
        explanation: "Dynamically profiled from ingested document metadata and cross-document checks.",
        disclaimer: "Heuristic indicator only — reflects observed provenance signals, not proof of truth.",
        documents_in_case: docsForSrc,
        active_attacks_count: srcAttacks.length,
        active_conflicts_count: srcConflicts.length
      };
    });
  }

  return { getSourcesForInvestigation };
})();
