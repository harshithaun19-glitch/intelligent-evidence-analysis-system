// CERBERUS-X Multimodal Extraction Engine (PDF.js, Tesseract.js, SheetJS, Mammoth.js, Native CSV/TXT)
window.CerberusX = window.CerberusX || {};

window.CerberusX.Extraction = (() => {
  const MAX_RECOMMENDED_BYTES = 15 * 1024 * 1024; // 15 MB browser guard

  function getLibraryStatus() {
    return {
      pdfjs: typeof window.pdfjsLib !== "undefined",
      tesseract: typeof window.Tesseract !== "undefined",
      xlsx: typeof window.XLSX !== "undefined",
      mammoth: typeof window.mammoth !== "undefined",
      chartjs: typeof window.Chart !== "undefined"
    };
  }

  function parseCsvRobust(text) {
    const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim().length > 0);
    if (!lines.length) return { headers: [], rows: [] };
    const splitLine = (line) => {
      const cells = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === "," && !inQuotes) {
          cells.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };
    const headers = splitLine(lines[0]);
    const rows = [];
    for (let i = 1; i < Math.min(lines.length, 500); i++) {
      const vals = splitLine(lines[i]);
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h || `Col_${idx + 1}`] = vals[idx] ?? "";
      });
      rows.push(obj);
    }
    return { headers, rows };
  }

  async function computeHashPrefix(arrayBuffer) {
    try {
      if (window.crypto && window.crypto.subtle) {
        const hashBuf = await window.crypto.subtle.digest("SHA-256", arrayBuffer);
        const arr = Array.from(new Uint8Array(hashBuf));
        return arr.slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("");
      }
    } catch (_) {}
    // Simple deterministic non-crypto fallback
    const view = new Uint8Array(arrayBuffer);
    let h = 2166136261;
    for (let i = 0; i < Math.min(view.length, 8192); i++) {
      h ^= view[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  async function extractPdf(file, onProgress) {
    if (typeof window.pdfjsLib === "undefined") {
      throw new Error("PDF.js library did not load (offline or CDN blocked). Upload TXT/CSV or retry when online.");
    }
    if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    }
    const buffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
    const pageTexts = [];
    let ocrUsed = false;

    for (let p = 1; p <= Math.min(pdf.numPages, 25); p++) {
      if (onProgress) onProgress(`Extracting PDF page ${p} of ${pdf.numPages}...`);
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const text = tc.items.map((item) => item.str).join(" ").trim();
      if (text.length >= 20) {
        pageTexts.push(`[Page ${p}]\n${text}`);
      } else if (typeof window.Tesseract !== "undefined") {
        // OCR fallback for image-only PDF page
        ocrUsed = true;
        if (onProgress) onProgress(`Image-only PDF page ${p}: running Tesseract.js OCR fallback...`);
        const viewport = page.getViewport({ scale: 1.8 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;
        const ocrRes = await window.Tesseract.recognize(canvas, "eng");
        const ocrText = (ocrRes?.data?.text || "").trim();
        pageTexts.push(`[Page ${p} OCR]\n${ocrText}`);
      } else {
        pageTexts.push(`[Page ${p}] (Image-only page detected; Tesseract.js OCR unavailable offline.)`);
      }
      // Yield to UI thread so browser never freezes
      await new Promise((r) => setTimeout(r, 0));
    }

    const fullText = pageTexts.join("\n\n").trim();
    if (!fullText) {
      throw new Error("PDF yielded zero extractable text.");
    }
    return {
      content: fullText,
      method: ocrUsed ? "PDF.js + Tesseract OCR Fallback" : "PDF.js Text Layer",
      metadata: { page_count: pdf.numPages, ocr_fallback_used: ocrUsed }
    };
  }

  async function extractImageOcr(file, onProgress) {
    if (typeof window.Tesseract === "undefined") {
      throw new Error("Tesseract.js OCR library did not load (offline or CDN blocked). Cannot OCR image without Tesseract.");
    }
    if (onProgress) onProgress(`Running Tesseract.js OCR on ${file.name}...`);
    const url = URL.createObjectURL(file);
    try {
      const res = await window.Tesseract.recognize(url, "eng", {
        logger: (m) => {
          if (m.status === "recognizing text" && onProgress) {
            onProgress(`OCR ${file.name}: ${Math.round((m.progress || 0) * 100)}%`);
          }
        }
      });
      const text = (res?.data?.text || "").trim();
      if (!text) {
        throw new Error("OCR completed but detected no legible text in the image.");
      }
      return {
        content: text,
        method: "Tesseract.js OCR",
        metadata: { ocr_confidence_note: `Mean word score ${Math.round(res?.data?.confidence || 0)}% (heuristic OCR indicator)` }
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function extractSpreadsheet(file, ext) {
    if (ext === "csv") {
      const text = await file.text();
      const parsed = parseCsvRobust(text);
      return {
        content: text.slice(0, 60000),
        table_data: parsed.rows,
        method: "Native RFC-4180 CSV Parser",
        metadata: { rows: parsed.rows.length, columns: parsed.headers }
      };
    }
    if (typeof window.XLSX === "undefined") {
      throw new Error("SheetJS (XLSX) library unavailable (offline or CDN blocked). Export spreadsheet as CSV and upload.");
    }
    const buffer = await file.arrayBuffer();
    const wb = window.XLSX.read(buffer, { type: "array" });
    const firstSheetName = wb.SheetNames[0];
    const sheet = wb.Sheets[firstSheetName];
    const csvText = window.XLSX.utils.sheet_to_csv(sheet);
    const jsonRows = window.XLSX.utils.sheet_to_json(sheet).slice(0, 500);
    return {
      content: csvText.slice(0, 60000),
      table_data: jsonRows,
      method: "SheetJS XLSX Parser",
      metadata: { sheet_name: firstSheetName, total_sheets: wb.SheetNames.length, rows: jsonRows.length }
    };
  }

  async function extractDocx(file) {
    if (typeof window.mammoth === "undefined") {
      throw new Error("Mammoth.js DOCX extractor unavailable (offline or CDN blocked).");
    }
    const buffer = await file.arrayBuffer();
    const result = await window.mammoth.extractRawText({ arrayBuffer: buffer });
    const text = (result?.value || "").trim();
    if (!text) throw new Error("DOCX contained no extractable text.");
    return {
      content: text,
      method: "Mammoth.js DOCX Extractor",
      metadata: { warnings: (result.messages || []).length }
    };
  }

  async function extractFile(file, onProgress) {
    if (file.size > MAX_RECOMMENDED_BYTES) {
      throw new Error(`File exceeds 15 MB browser memory guard (${(file.size / 1048576).toFixed(1)} MB). Split or trim file first.`);
    }
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const buf = await file.arrayBuffer();
    const hashPrefix = await computeHashPrefix(buf);

    let extracted;
    if (ext === "txt" || ext === "md" || ext === "log" || ext === "json") {
      const text = await file.text();
      if (!text.trim()) throw new Error("Text file is empty.");
      extracted = { content: text.slice(0, 120000), method: "UTF-8 Text Reader", metadata: { truncated: text.length > 120000 } };
    } else if (ext === "csv" || ext === "xlsx" || ext === "xls") {
      extracted = await extractSpreadsheet(file, ext);
    } else if (ext === "pdf") {
      extracted = await extractPdf(file, onProgress);
    } else if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
      extracted = await extractImageOcr(file, onProgress);
    } else if (ext === "docx") {
      extracted = await extractDocx(file);
    } else {
      throw new Error(`Unsupported file extension ".${ext}". Supported: PDF, PNG, JPG, TXT, CSV, XLSX, DOCX.`);
    }

    const modality = ["png", "jpg", "jpeg", "webp"].includes(ext) ? "image" : (ext === "xls" ? "xlsx" : ext);
    return {
      ...extracted,
      modality,
      metadata: {
        ...(extracted.metadata || {}),
        hash_sha256_prefix: hashPrefix,
        last_modified_iso: file.lastModified ? new Date(file.lastModified).toISOString() : null
      }
    };
  }

  return { extractFile, getLibraryStatus, parseCsvRobust };
})();
