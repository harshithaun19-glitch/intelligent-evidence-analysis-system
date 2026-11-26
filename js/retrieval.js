// CERBERUS-X RAG-Inspired Passage Retriever (Lexical BM25-like + Entity Overlap)
// Designed so a DPR / Vector Embedding backend can replace retrieveTopK() cleanly.
window.CerberusX = window.CerberusX || {};

window.CerberusX.Retrieval = (() => {
  const STOPWORDS = new Set([
    "the", "and", "for", "with", "that", "this", "from", "were", "was", "are",
    "have", "has", "had", "into", "across", "prior", "about", "total", "all",
    "not", "but", "they", "their", "its", "did", "does", "between"
  ]);

  function tokenize(text) {
    return (text || "")
      .toLowerCase()
      .replace(/[^a-z0-9$.%\s-]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 2 && !STOPWORDS.has(t));
  }

  function chunkDocument(doc) {
    const safeContent = window.CerberusX.Adversarial
      ? window.CerberusX.Adversarial.stripDirectives(doc.content || "")
      : (doc.content || "");
    const lines = safeContent.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    return lines.map((line, idx) => ({
      document_id: doc.id,
      document_title: doc.title,
      source_id: doc.source_id,
      location_ref: `Line ${idx + 1}`,
      text: line
    }));
  }

  function scorePassage(queryTokens, passageText) {
    const pTokens = tokenize(passageText);
    if (!pTokens.length || !queryTokens.length) return 0;
    const pSet = new Set(pTokens);
    let matches = 0;
    for (const qt of queryTokens) {
      if (pSet.has(qt)) matches++;
    }
    return matches / Math.sqrt(queryTokens.length * Math.max(pSet.size, 3));
  }

  function retrieveTopK(queryText, documents, k = 5) {
    const qTokens = tokenize(queryText);
    const candidates = [];
    for (const doc of documents) {
      if (doc.extraction_status !== "success") continue;
      const chunks = chunkDocument(doc);
      for (const chunk of chunks) {
        const score = scorePassage(qTokens, chunk.text);
        if (score > 0.14) {
          candidates.push({ ...chunk, score: Number(score.toFixed(3)) });
        }
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, k);
  }

  return { retrieveTopK, tokenize, chunkDocument };
})();
