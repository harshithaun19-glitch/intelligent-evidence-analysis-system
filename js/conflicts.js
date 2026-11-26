// CERBERUS-X Conflict Radar Engine (Date, Numerical, Entity, Location, Status, Factual)
window.CerberusX = window.CerberusX || {};

window.CerberusX.Conflicts = (() => {
  function extractYears(text) {
    return Array.from(new Set((text.match(/\b(?:19|20)\d{2}\b/g) || [])));
  }

  function extractCurrenciesOrNumbers(text) {
    const results = [];
    const curRegex = /\$\s?(\d+(?:\.\d+)?)\s?(million|billion|M|B)?/gi;
    let m;
    while ((m = curRegex.exec(text)) !== null) {
      const val = parseFloat(m[1]);
      const mult = m[2] ? m[2].toLowerCase() : "";
      results.push({ raw: m[0], value: val, unit: mult.startsWith("b") ? "B" : mult.startsWith("m") ? "M" : "USD" });
    }
    const pctRegex = /(\d+(?:\.\d+)?)\s?%/g;
    while ((m = pctRegex.exec(text)) !== null) {
      results.push({ raw: m[0], value: parseFloat(m[1]), unit: "%" });
    }
    return results;
  }

  function sharedTopicScore(textA, textB) {
    const tok = window.CerberusX.Retrieval.tokenize;
    const setA = new Set(tok(textA));
    const setB = new Set(tok(textB));
    let common = 0;
    for (const w of setA) {
      if (setB.has(w) && !/^\d/.test(w)) common++;
    }
    return common;
  }

  function detectDynamicConflicts(investigationId, documents, existingConflicts) {
    const invDocs = documents.filter((d) => d.investigation_id === investigationId && d.extraction_status === "success");
    const found = [...existingConflicts.filter((c) => c.investigation_id === investigationId)];
    const existingKeys = new Set(found.map((c) => `${c.claim_a?.document_id}|${c.claim_b?.document_id}|${c.category}`));

    // Compare pairs of distinct documents for user-added or newly discovered contradictions
    for (let i = 0; i < invDocs.length; i++) {
      for (let j = i + 1; j < invDocs.length; j++) {
        const docA = invDocs[i];
        const docB = invDocs[j];
        const textA = window.CerberusX.Adversarial ? window.CerberusX.Adversarial.stripDirectives(docA.content) : docA.content;
        const textB = window.CerberusX.Adversarial ? window.CerberusX.Adversarial.stripDirectives(docB.content) : docB.content;

        if (sharedTopicScore(textA, textB) < 3) continue;

        // 1. Check Date / Year conflict in sentences sharing subject context
        const yearsA = extractYears(textA);
        const yearsB = extractYears(textB);
        if (yearsA.length && yearsB.length) {
          const diffYears = yearsA.filter((y) => !yearsB.includes(y));
          const key = `${docA.id}|${docB.id}|date`;
          const revKey = `${docB.id}|${docA.id}|date`;
          if (diffYears.length && !existingKeys.has(key) && !existingKeys.has(revKey)) {
            if (/complet|graduat|occurred|sign-off|issued/i.test(textA) && /complet|graduat|occurred|sign-off|issued/i.test(textB)) {
              existingKeys.add(key);
              found.push({
                id: `CNF-DYN-${docA.id}-${docB.id}-DATE`,
                investigation_id: investigationId,
                category: "date",
                severity: "MEDIUM",
                status: "UNRESOLVED",
                title: `Date Variance Detected (${yearsA[0]} vs ${yearsB[0]})`,
                claim_a: { document_id: docA.id, source_name: docA.title, published_at: docA.published_at || "Undated", excerpt: textA.slice(0, 220) },
                claim_b: { document_id: docB.id, source_name: docB.title, published_at: docB.published_at || "Undated", excerpt: textB.slice(0, 220) },
                explanation: `Detected differing year references (${yearsA.join(", ")} vs ${yearsB.join(", ")}) across documents sharing topic keywords.`,
                context_analysis: "Verify whether these dates refer to distinct project phases/milestones or a genuine factual contradiction."
              });
            }
          }
        }

        // 2. Check Numerical / Currency / Percentage conflict
        const numsA = extractCurrenciesOrNumbers(textA);
        const numsB = extractCurrenciesOrNumbers(textB);
        for (const na of numsA) {
          for (const nb of numsB) {
            if (na.unit === nb.unit && Math.abs(na.value - nb.value) > 0.01) {
              const key = `${docA.id}|${docB.id}|numerical`;
              const revKey = `${docB.id}|${docA.id}|numerical`;
              if (!existingKeys.has(key) && !existingKeys.has(revKey)) {
                existingKeys.add(key);
                found.push({
                  id: `CNF-DYN-${docA.id}-${docB.id}-NUM`,
                  investigation_id: investigationId,
                  category: "numerical",
                  severity: "HIGH",
                  status: "UNRESOLVED",
                  title: `Numerical Discrepancy (${na.raw} vs ${nb.raw})`,
                  claim_a: { document_id: docA.id, source_name: docA.title, published_at: docA.published_at || "Undated", excerpt: textA.slice(0, 220) },
                  claim_b: { document_id: docB.id, source_name: docB.title, published_at: docB.published_at || "Undated", excerpt: textB.slice(0, 220) },
                  explanation: `Documents report different ${na.unit} figures (${na.raw} vs ${nb.raw}) on overlapping subject terms.`,
                  context_analysis: "Check whether figures measure gross vs net, recognized vs deferred, or separate reporting periods."
                });
              }
            }
          }
        }

        // 3. Negation / Status contradiction
        const negA = /\b(no\s+boil-water|zero\s+incidents|no\s+hail|not\s+completed|never)\b/i.test(textA);
        const negB = /\b(no\s+boil-water|zero\s+incidents|no\s+hail|not\s+completed|never)\b/i.test(textB);
        if (negA !== negB) {
          const key = `${docA.id}|${docB.id}|factual`;
          const revKey = `${docB.id}|${docA.id}|factual`;
          if (!existingKeys.has(key) && !existingKeys.has(revKey)) {
            existingKeys.add(key);
            found.push({
              id: `CNF-DYN-${docA.id}-${docB.id}-FACT`,
              investigation_id: investigationId,
              category: "factual",
              severity: "HIGH",
              status: "UNRESOLVED",
              title: `Assertion vs Negation Conflict (${docA.title} vs ${docB.title})`,
              claim_a: { document_id: docA.id, source_name: docA.title, published_at: docA.published_at || "Undated", excerpt: textA.slice(0, 220) },
              claim_b: { document_id: docB.id, source_name: docB.title, published_at: docB.published_at || "Undated", excerpt: textB.slice(0, 220) },
              explanation: "One source asserts an event or status while the other explicitly negates it.",
              context_analysis: "Requires primary record inspection to determine which scope or timestamp applies."
            });
          }
        }
      }
    }
    return found;
  }

  return { detectDynamicConflicts };
})();
