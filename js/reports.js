// CERBERUS-X Investigation Report Generator & Dataset Importer
window.CerberusX = window.CerberusX || {};

window.CerberusX.Reports = (() => {
  function generateReportData(investigationId, state) {
    const inv = state.investigations.find((i) => i.id === investigationId) || {};
    const docs = state.documents.filter((d) => d.investigation_id === investigationId);
    const claims = state.claims.filter((c) => c.investigation_id === investigationId);
    const conflicts = (state.conflicts || []).filter((c) => c.investigation_id === investigationId);
    const attacks = (state.attacks || []).filter((a) => a.investigation_id === investigationId);
    const sources = window.CerberusX.Reliability.getSourcesForInvestigation(investigationId, state);
    const verdicts = claims.map((c) => window.CerberusX.Verdict.evaluateClaim(c, state));

    return {
      report_id: `RPT-${investigationId}`,
      generated_at: new Date().toISOString(),
      investigation: inv,
      documents: docs,
      claims,
      conflicts,
      sources,
      attacks,
      verdicts
    };
  }

  function exportInvestigationJson(investigationId, state) {
    const report = generateReportData(investigationId, state);
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cerberus-x-${investigationId.toLowerCase()}-report.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Supports importing FEVER, FEVEROUS, DocVQA, TABFACT, or CERBERUS-X formatted JSON arrays/objects
  function importExternalDataset(jsonText, activeInvId, state) {
    const parsed = JSON.parse(jsonText);
    const records = Array.isArray(parsed)
      ? parsed
      : (parsed.claims || parsed.data || parsed.records || [parsed]);

    let addedClaims = 0;
    let addedDocs = 0;

    records.slice(0, 100).forEach((rec, idx) => {
      if (rec.claim || rec.text || rec.question) {
        const claimText = rec.claim || rec.text || rec.question;
        const rawLabel = (rec.label || rec.verdict || "INSUFFICIENT_EVIDENCE").toUpperCase();
        const verdict = rawLabel.includes("SUPPORT")
          ? "SUPPORTED"
          : rawLabel.includes("REFUTE")
            ? "REFUTED"
            : rawLabel.includes("CONFLICT")
              ? "CONFLICTING_EVIDENCE"
              : "INSUFFICIENT_EVIDENCE";

        state.claims.push({
          id: `CLM-IMP-${Date.now().toString().slice(-5)}-${idx + 1}`,
          investigation_id: rec.investigation_id || activeInvId,
          document_id: rec.document_id || null,
          text: String(claimText),
          claim_type: rec.claim_type || "factual",
          entities: window.CerberusX.Entities.extractEntitiesFromText(String(claimText)),
          verdict,
          dataset_origin: rec.dataset_origin || parsed.dataset_name || "Imported-External-JSON",
          reasoning: rec.reasoning || `Imported external benchmark record (Original label: ${rawLabel}).`
        });
        addedClaims++;
      }
      if (rec.content && rec.title) {
        state.documents.push({
          id: rec.id || `DOC-IMP-${Date.now().toString().slice(-5)}-${idx + 1}`,
          investigation_id: rec.investigation_id || activeInvId,
          title: String(rec.title),
          file_name: rec.file_name || `${rec.id || idx}.json`,
          modality: rec.modality || "txt",
          size_bytes: String(rec.content).length,
          source_id: rec.source_id || "SRC-IMPORTED",
          published_at: rec.published_at || null,
          created_at: rec.created_at || null,
          uploaded_at: new Date().toISOString(),
          extracted_at: new Date().toISOString(),
          extraction_method: "JSON Dataset Import",
          extraction_status: "success",
          dataset_origin: rec.dataset_origin || "Imported-External-JSON",
          metadata: rec.metadata || {},
          content: String(rec.content)
        });
        addedDocs++;
      }
    });

    if (addedClaims === 0 && addedDocs === 0) {
      throw new Error("No recognized claim or document fields found in JSON (expected 'claim'/'text' or 'title'+'content').");
    }
    return { addedClaims, addedDocs };
  }

  return { generateReportData, exportInvestigationJson, importExternalDataset };
})();
