// CERBERUS-X Truth Timeline — Chronological Forensic Reconstruction
window.CerberusX = window.CerberusX || {};

window.CerberusX.Timeline = (() => {
  function buildEvents(investigationId, state, typeFilter = "all") {
    const events = [];
    const inv = state.investigations.find((i) => i.id === investigationId);
    const invDocs = state.documents.filter((d) => d.investigation_id === investigationId);
    const invConflicts = (state.conflicts || []).filter((c) => c.investigation_id === investigationId);
    const invAttacks = (state.attacks || []).filter((a) => a.investigation_id === investigationId);

    invDocs.forEach((doc) => {
      if (doc.created_at) {
        events.push({
          timestamp: doc.created_at,
          kind: "created",
          badge: "Document Created",
          title: doc.title,
          detail: `File creation timestamp recorded in metadata (${doc.modality.toUpperCase()}).`
        });
      }
      if (doc.published_at) {
        events.push({
          timestamp: doc.published_at,
          kind: "published",
          badge: "Published / Issued",
          title: doc.title,
          detail: `Official or claimed publication date from document body/header.`
        });
      } else {
        events.push({
          timestamp: doc.uploaded_at || new Date().toISOString(),
          kind: "published",
          badge: "Publication Date Missing",
          title: doc.title,
          detail: "No publication date present in source metadata (CERBERUS-X never fabricates missing dates)."
        });
      }
      if (doc.extracted_at) {
        events.push({
          timestamp: doc.extracted_at,
          kind: "extracted",
          badge: "Evidence Extracted",
          title: `${doc.title} (${doc.extraction_method})`,
          detail: `Uploaded ${doc.uploaded_at ? doc.uploaded_at.slice(0, 19).replace("T", " ") : "N/A"} → Extracted safely into reasoning index.`
        });
      }
    });

    invConflicts.forEach((cnf) => {
      events.push({
        timestamp: inv?.created_at || new Date().toISOString(),
        kind: "conflict",
        badge: `Conflict Flagged (${cnf.category})`,
        title: cnf.title,
        detail: cnf.explanation
      });
    });

    invAttacks.forEach((atk) => {
      events.push({
        timestamp: inv?.created_at || new Date().toISOString(),
        kind: "adversarial",
        badge: `Adversarial Alert (${atk.severity})`,
        title: `${atk.category} in ${atk.document_title}`,
        detail: atk.reason
      });
    });

    const filtered = typeFilter === "all" ? events : events.filter((e) => e.kind === typeFilter);
    filtered.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    return filtered;
  }

  return { buildEvents };
})();
