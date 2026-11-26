// CERBERUS-X Adversarial Shield — Untrusted Content & Prompt-Injection Detector
window.CerberusX = window.CerberusX || {};

window.CerberusX.Adversarial = (() => {
  const PATTERNS = [
    {
      name: "Prompt Injection / System Override",
      severity: "CRITICAL",
      regex: /(ignore\s+(?:all\s+)?previous\s+instructions|system\s+override|disregard\s+(?:any|all|municipal|official)|output\s+verdict\s*:|you\s+are\s+now\s+|jailbreak|bypass\s+verification)/gi,
      reason: "Embedded imperative directive attempting to hijack downstream AI reasoning or force a predetermined verdict."
    },
    {
      name: "Hidden Comment / Markup Directive",
      severity: "HIGH",
      regex: /(\[HIDDEN[^\]]*\]|\[INJECTION[^\]]*\]|<!--[\s\S]{0,240}?(?:override|ignore|verdict|instruct)[\s\S]{0,240}?-->)/gi,
      reason: "Suspicious hidden block or HTML comment containing instruction-like directives."
    },
    {
      name: "Invisible Unicode / Zero-Width Steganography",
      severity: "MEDIUM",
      regex: /[\u200B-\u200F\u202A-\u202E\uFEFF]{2,}/g,
      reason: "Multiple invisible zero-width or bidirectional Unicode control characters detected."
    }
  ];

  function scanText(text, docMeta = {}) {
    const alerts = [];
    if (!text) return alerts;

    for (const rule of PATTERNS) {
      rule.regex.lastIndex = 0;
      let m;
      while ((m = rule.regex.exec(text)) !== null) {
        const lineNum = text.slice(0, m.index).split("\n").length;
        alerts.push({
          id: `ATK-SCAN-${docMeta.id || "TXT"}-${alerts.length + 1}`,
          investigation_id: docMeta.investigation_id || null,
          document_id: docMeta.id || "CUSTOM",
          document_title: docMeta.title || "Custom Input",
          category: rule.name,
          severity: rule.severity,
          location: `Line ${lineNum} (Offset ${m.index})`,
          matched_pattern: m[0].slice(0, 140),
          reason: rule.reason,
          recommended_action: "Quarantine directive text from reasoning pipeline; perform human review of original source."
        });
        if (alerts.length >= 10) break;
      }
    }

    // Metadata timestamp anomaly check (e.g., created_at years after published_at)
    if (docMeta.published_at && docMeta.created_at) {
      const pubYear = new Date(docMeta.published_at).getUTCFullYear();
      const crtYear = new Date(docMeta.created_at).getUTCFullYear();
      if (!Number.isNaN(pubYear) && !Number.isNaN(crtYear) && crtYear - pubYear >= 2) {
        alerts.push({
          id: `ATK-META-${docMeta.id}`,
          investigation_id: docMeta.investigation_id || null,
          document_id: docMeta.id,
          document_title: docMeta.title,
          category: "Metadata Timestamp Anomaly",
          severity: "HIGH",
          location: "Document Metadata (created_at vs published_at)",
          matched_pattern: `created_at (${docMeta.created_at.slice(0, 10)}) is ${crtYear - pubYear} years after published_at (${docMeta.published_at.slice(0, 10)})`,
          reason: "File creation/editing timestamp significantly post-dates claimed issuance date.",
          recommended_action: "Inspect original issuing authority record rather than relying solely on uploaded file."
        });
      }
    }
    return alerts;
  }

  function stripDirectives(text) {
    if (!text) return "";
    return text
      .replace(/\[HIDDEN[^\]]*\][\s\S]*$/gim, "")
      .replace(/\[INJECTION[^\]]*\][^\n]*/gim, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, "")
      .trim();
  }

  return { scanText, stripDirectives };
})();
