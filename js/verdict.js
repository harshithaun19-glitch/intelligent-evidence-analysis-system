// CERBERUS-X Explainable Verdict Engine & Evidence Blind Spot Detector
window.CerberusX = window.CerberusX || {};

window.CerberusX.Verdict = (() => {
  function buildBlindSpots(claim, supporting, contradicting, missingInfo, invDocs) {
    const known = [];
    const unknown = [];
    const missingSources = [];
    const nextSteps = [];

    if (supporting.length) known.push(`${supporting.length} source passage(s) support portions of this claim.`);
    if (contradicting.length) known.push(`${contradicting.length} source passage(s) contradict this claim.`);
    if (!supporting.length && !contradicting.length) known.push("Claim text is logged, but no corroborating primary passage was retrieved.");

    if (missingInfo.length) {
      missingInfo.forEach((m) => unknown.push(m.excerpt));
    }

    if (claim.verdict === "INSUFFICIENT_EVIDENCE") {
      unknown.push("Independent primary verification or raw supporting attachment is absent from the investigation corpus.");
      missingSources.push("Independent third-party audit, signed lab/engineering certificate, or supplemental dataset split.");
      nextSteps.push("Request primary signed records from the issuing institution.");
      nextSteps.push("Upload missing supplemental appendices or raw CSV telemetry.");
    } else if (claim.verdict === "CONFLICTING_EVIDENCE") {
      unknown.push("Which source reflects final authoritative scope vs preliminary or uncertified definitions.");
      missingSources.push("Reconciliation memo or signed change-order bridging the conflicting timestamps/figures.");
      nextSteps.push("Compare issuance dates and inspect primary accounting/registry signatures.");
      nextSteps.push("Verify whether definitions differ (e.g., gross vs recognized, conditional vs final acceptance).");
    } else if (claim.verdict === "REFUTED") {
      unknown.push("Whether the discrepancy stems from clerical error or intentional alteration.");
      nextSteps.push("Check Adversarial Shield for metadata anomalies and archive original evidence.");
    } else {
      if (invDocs.length < 2) {
        unknown.push("Corroboration relies on limited document count.");
        nextSteps.push("Add at least one independent secondary source for stronger provenance.");
      } else {
        nextSteps.push("Archive printable investigation report with SHA-256 hash prefixes.");
      }
    }

    return { known, unknown, missingSources, nextSteps };
  }

  function evaluateClaim(claim, state) {
    const invDocs = state.documents.filter((d) => d.investigation_id === claim.investigation_id);
    const linkedEvidence = (state.evidence || []).filter((e) => e.claim_id === claim.id);

    let supporting = linkedEvidence.filter((e) => e.stance === "SUPPORTS");
    let contradicting = linkedEvidence.filter((e) => e.stance === "CONTRADICTS");
    const missingInfo = linkedEvidence.filter((e) => e.stance === "MISSING_INFO");

    // If claim was auto-extracted without pre-linked evidence, use Retrieval top-K
    if (!linkedEvidence.length && window.CerberusX.Retrieval) {
      const retrieved = window.CerberusX.Retrieval.retrieveTopK(claim.text, invDocs, 4);
      supporting = retrieved.map((r, idx) => ({
        id: `EVD-RET-${claim.id}-${idx + 1}`,
        claim_id: claim.id,
        document_id: r.document_id,
        stance: "RETRIEVED_CONTEXT",
        location_ref: r.location_ref,
        excerpt: r.text,
        dataset_origin: "Deterministic-Retriever"
      }));
    }

    const blindSpots = buildBlindSpots(claim, supporting, contradicting, missingInfo, invDocs);

    return {
      claim,
      verdict: claim.verdict || "INSUFFICIENT_EVIDENCE",
      supporting,
      contradicting,
      missingInfo,
      reasoning: claim.reasoning || "Evaluated via deterministic retrieval and cross-document conflict checks.",
      limitations: "Deterministic lexical/numeric rules in browser prototype; no external neural NLI model or statistical calibration applied.",
      blindSpots
    };
  }

  function evaluateAdHocQuestion(question, investigationId, state) {
    const invDocs = state.documents.filter((d) => d.investigation_id === investigationId && d.extraction_status === "success");
    const topK = window.CerberusX.Retrieval ? window.CerberusX.Retrieval.retrieveTopK(question, invDocs, 5) : [];
    const conflicts = (state.conflicts || []).filter((c) => c.investigation_id === investigationId);

    const hasRelevantConflict = conflicts.some((c) => {
      const qToks = window.CerberusX.Retrieval.tokenize(question);
      const cText = `${c.title} ${c.explanation}`.toLowerCase();
      return qToks.some((t) => cText.includes(t));
    });

    let verdict = "INSUFFICIENT_EVIDENCE";
    let reasoning = "No matching passages with sufficient lexical overlap were found in the current investigation documents.";
    if (topK.length > 0 && hasRelevantConflict) {
      verdict = "CONFLICTING_EVIDENCE";
      reasoning = `Retrieved ${topK.length} relevant passage(s), and active Conflict Radar records show unresolved contradictions on this topic.`;
    } else if (topK.length >= 2) {
      verdict = "SUPPORTED";
      reasoning = `Retrieved ${topK.length} corroborating passage(s) across case documents with no direct contradiction detected for these terms.`;
    } else if (topK.length === 1) {
      verdict = "INSUFFICIENT_EVIDENCE";
      reasoning = "Only 1 matching passage was found; single-source match is insufficient for independent corroboration.";
    }

    const syntheticClaim = {
      id: "CLM-QUERY-ADHOC",
      investigation_id: investigationId,
      document_id: topK[0]?.document_id || null,
      text: question,
      verdict,
      reasoning
    };
    const supporting = topK.map((r, idx) => ({
      id: `EVD-Q-${idx + 1}`,
      document_id: r.document_id,
      location_ref: r.location_ref,
      excerpt: r.text,
      stance: "RETRIEVED_CONTEXT"
    }));
    const blindSpots = buildBlindSpots(syntheticClaim, supporting, [], [], invDocs);

    return {
      claim: syntheticClaim,
      verdict,
      supporting,
      contradicting: [],
      missingInfo: [],
      reasoning,
      limitations: "Ad-hoc query uses deterministic keyword/passage retrieval without semantic neural embeddings.",
      blindSpots
    };
  }

  return { evaluateClaim, evaluateAdHocQuestion };
})();
