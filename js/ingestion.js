// CERBERUS-X Multimodal Ingestion Orchestrator
window.CerberusX = window.CerberusX || {};

window.CerberusX.Ingestion = (() => {
  async function ingestFiles(files, investigationId, state, onProgress) {
    const results = [];
    const fileArray = Array.from(files || []);
    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      const nowIso = new Date().toISOString();
      const docId = `DOC-USR-${Date.now().toString().slice(-5)}-${i + 1}`;
      const sourceId = `SRC-USR-${docId}`;
      if (onProgress) onProgress(Math.round(((i + 0.2) / fileArray.length) * 100), `Extracting ${file.name}...`);

      try {
        const res = await window.CerberusX.Extraction.extractFile(file, (msg) => {
          if (onProgress) onProgress(Math.round(((i + 0.6) / fileArray.length) * 100), msg);
        });

        const doc = {
          id: docId,
          investigation_id: investigationId,
          title: file.name,
          file_name: file.name,
          modality: res.modality,
          mime_type: file.type || "application/octet-stream",
          size_bytes: file.size,
          source_id: sourceId,
          published_at: null, // Never invent publication date
          created_at: res.metadata?.last_modified_iso || null,
          uploaded_at: nowIso,
          extracted_at: new Date().toISOString(),
          extraction_method: res.method,
          extraction_status: "success",
          dataset_origin: "User-Uploaded",
          metadata: res.metadata || {},
          table_data: res.table_data || null,
          content: res.content
        };

        state.documents.push(doc);
        // Ensure a corresponding source profile exists
        if (!state.sources.some((s) => s.id === sourceId)) {
          state.sources.push({
            id: sourceId,
            name: `User Upload: ${file.name}`,
            category: "User-Provided Evidence",
            observed_facts: {
              published_dates_present: false,
              cryptographic_hash_logged: Boolean(res.metadata?.hash_sha256_prefix),
              author_attribution: "Local Upload (Unverified)",
              corroborated_claims_count: 0,
              contradicted_claims_count: 0,
              metadata_anomalies: 0
            },
            heuristic_indicators: {
              provenance_completeness: 48,
              internal_consistency: 70,
              independent_corroboration: 20,
              tampering_risk: "UNKNOWN"
            },
            explanation: "Newly ingested user file; provenance and corroboration update dynamically as claims are cross-checked.",
            disclaimer: "Heuristic indicator only — reflects observed provenance and consistency signals, not proof of truth."
          });
        }
        results.push({ ok: true, doc });
      } catch (err) {
        const failedDoc = {
          id: docId,
          investigation_id: investigationId,
          title: file.name,
          file_name: file.name,
          modality: (file.name.split(".").pop() || "unknown").toLowerCase(),
          mime_type: file.type || "application/octet-stream",
          size_bytes: file.size,
          source_id: sourceId,
          published_at: null,
          created_at: null,
          uploaded_at: nowIso,
          extracted_at: null,
          extraction_method: "Failed",
          extraction_status: "failed",
          extraction_error: err.message || "Unknown extraction error",
          dataset_origin: "User-Uploaded",
          metadata: {},
          content: ""
        };
        state.documents.push(failedDoc);
        results.push({ ok: false, doc: failedDoc, error: failedDoc.extraction_error });
      }
      if (onProgress) onProgress(Math.round(((i + 1) / fileArray.length) * 100), `Processed ${file.name}`);
    }
    return results;
  }

  function ingestRawText(title, text, sourceLabel, investigationId, state) {
    const nowIso = new Date().toISOString();
    const docId = `DOC-TXT-${Date.now().toString().slice(-6)}`;
    const sourceId = `SRC-TXT-${docId}`;
    const doc = {
      id: docId,
      investigation_id: investigationId,
      title: title || `Pasted Evidence ${docId}`,
      file_name: `${docId.toLowerCase()}.txt`,
      modality: "txt",
      mime_type: "text/plain",
      size_bytes: new Blob([text]).size,
      source_id: sourceId,
      published_at: null,
      created_at: nowIso,
      uploaded_at: nowIso,
      extracted_at: nowIso,
      extraction_method: "Direct Text Input",
      extraction_status: "success",
      dataset_origin: "User-Pasted",
      metadata: { word_count: text.trim().split(/\s+/).length },
      content: text
    };
    state.documents.push(doc);
    state.sources.push({
      id: sourceId,
      name: sourceLabel || `Pasted Source (${title || docId})`,
      category: "User-Pasted Text",
      observed_facts: {
        published_dates_present: false,
        cryptographic_hash_logged: false,
        author_attribution: sourceLabel || "Manual Entry",
        corroborated_claims_count: 0,
        contradicted_claims_count: 0,
        metadata_anomalies: 0
      },
      heuristic_indicators: {
        provenance_completeness: 40,
        internal_consistency: 65,
        independent_corroboration: 15,
        tampering_risk: "LOW"
      },
      explanation: "Manually pasted text evidence; cross-reference with independent primary documents.",
      disclaimer: "Heuristic indicator only — not proof of truth."
    });
    return doc;
  }

  return { ingestFiles, ingestRawText };
})();
