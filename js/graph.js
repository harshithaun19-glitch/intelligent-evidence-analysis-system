// CERBERUS-X Rose Evidence Knowledge Graph (Interactive SVG Graph)
window.CerberusX = window.CerberusX || {};

window.CerberusX.Graph = (() => {
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let selectedNodeId = null;
  let isDragging = false;
  let dragStart = { x: 0, y: 0 };

  function buildGraphData(investigationId, state, filters = {}) {
    const nodesMap = new Map();
    const edges = [];

    const invDocs = state.documents.filter((d) => d.investigation_id === investigationId);
    const invClaims = state.claims.filter((c) => c.investigation_id === investigationId);
    const invEvidence = (state.evidence || []).filter((e) => invClaims.some((c) => c.id === e.claim_id));
    const invConflicts = (state.conflicts || []).filter((c) => c.investigation_id === investigationId);

    const addNode = (node) => {
      if (!nodesMap.has(node.id) && nodesMap.size < 55) {
        nodesMap.set(node.id, node);
      }
    };

    invDocs.forEach((doc) => {
      addNode({
        id: doc.id,
        type: "document",
        label: doc.title.length > 26 ? `${doc.title.slice(0, 24)}…` : doc.title,
        fullTitle: doc.title,
        meta: `${doc.modality.toUpperCase()} • ${doc.extraction_method}`,
        data: doc
      });
      if (doc.source_id) {
        const src = state.sources.find((s) => s.id === doc.source_id);
        addNode({
          id: doc.source_id,
          type: "source",
          label: src ? (src.name.length > 24 ? `${src.name.slice(0, 22)}…` : src.name) : doc.source_id,
          fullTitle: src ? src.name : doc.source_id,
          meta: src ? src.category : "Evidence Source",
          data: src || { id: doc.source_id, name: doc.source_id }
        });
        edges.push({ from: doc.id, to: doc.source_id, type: "derived", label: "DERIVED_FROM" });
      }
    });

    invClaims.forEach((claim) => {
      addNode({
        id: claim.id,
        type: "claim",
        verdict: claim.verdict,
        label: claim.text.length > 28 ? `${claim.text.slice(0, 26)}…` : claim.text,
        fullTitle: claim.text,
        meta: `Verdict: ${claim.verdict}`,
        data: claim
      });
      if (claim.document_id && nodesMap.has(claim.document_id)) {
        edges.push({ from: claim.id, to: claim.document_id, type: "mentions", label: "EXTRACTED_FROM" });
      }
      (claim.entities || []).slice(0, 4).forEach((ent) => {
        const entId = `ENT-${ent.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        addNode({
          id: entId,
          type: "entity",
          label: ent.length > 22 ? `${ent.slice(0, 20)}…` : ent,
          fullTitle: ent,
          meta: "Extracted Entity / Location",
          data: { name: ent }
        });
        edges.push({ from: claim.id, to: entId, type: "mentions", label: "MENTIONS" });
      });
    });

    invEvidence.forEach((ev) => {
      if (nodesMap.has(ev.claim_id) && nodesMap.has(ev.document_id)) {
        if (ev.stance === "SUPPORTS") {
          edges.push({ from: ev.document_id, to: ev.claim_id, type: "supports", label: "SUPPORTS" });
        } else if (ev.stance === "CONTRADICTS") {
          edges.push({ from: ev.document_id, to: ev.claim_id, type: "contradicts", label: "CONTRADICTS" });
        }
      }
    });

    invConflicts.forEach((cnf) => {
      if (nodesMap.has(cnf.claim_a?.document_id) && nodesMap.has(cnf.claim_b?.document_id)) {
        edges.push({
          from: cnf.claim_a.document_id,
          to: cnf.claim_b.document_id,
          type: "contradicts",
          label: `CONFLICT (${cnf.category.toUpperCase()})`
        });
      }
    });

    let nodes = Array.from(nodesMap.values());
    if (filters.nodeType && filters.nodeType !== "all") {
      nodes = nodes.filter((n) => n.type === filters.nodeType);
    }
    if (filters.verdict && filters.verdict !== "all") {
      nodes = nodes.filter((n) => n.type !== "claim" || n.verdict === filters.verdict);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      nodes = nodes.filter((n) => (n.fullTitle || "").toLowerCase().includes(q) || n.id.toLowerCase().includes(q));
    }

    const visibleIds = new Set(nodes.map((n) => n.id));
    const filteredEdges = edges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to));

    const groups = { claim: [], document: [], entity: [], source: [] };
    nodes.forEach((n) => (groups[n.type] || groups.entity).push(n));

    const cx = 480;
    const cy = 280;
    const placeRing = (arr, rx, ry, angleOffset = 0) => {
      arr.forEach((n, idx) => {
        const angle = angleOffset + (2 * Math.PI * idx) / Math.max(arr.length, 1);
        n.x = cx + rx * Math.cos(angle);
        n.y = cy + ry * Math.sin(angle);
      });
    };

    placeRing(groups.claim, groups.claim.length <= 1 ? 0 : 120, groups.claim.length <= 1 ? 0 : 85, 0.2);
    placeRing(groups.document, 250, 165, 0.6);
    placeRing(groups.entity, 385, 225, 0.1);
    placeRing(groups.source, 340, 210, 1.4);

    return { nodes, edges: filteredEdges };
  }

  function nodeColor(node) {
    if (node.type === "claim") {
      return (node.verdict === "REFUTED" || node.verdict === "CONFLICTING_EVIDENCE") ? "#b83230" : "#db2777";
    }
    if (node.type === "document") return "#854d0e";
    if (node.type === "source") return "#6b5860";
    return "#be185d";
  }

  function render(investigationId, state, filters = {}, onSelectCallback) {
    const svg = document.getElementById("truthgraph-svg");
    if (!svg) return { nodeCount: 0, edgeCount: 0 };
    const { nodes, edges } = buildGraphData(investigationId, state, filters);

    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const NS = "http://www.w3.org/2000/svg";
    const viewport = document.createElementNS(NS, "g");
    viewport.setAttribute("id", "graph-viewport");
    viewport.setAttribute("transform", `translate(${panX}, ${panY}) scale(${zoom})`);
    svg.appendChild(viewport);

    if (!nodes.length) {
      const emptyText = document.createElementNS(NS, "text");
      emptyText.setAttribute("x", "480");
      emptyText.setAttribute("y", "280");
      emptyText.setAttribute("text-anchor", "middle");
      emptyText.setAttribute("fill", "#8b727d");
      emptyText.textContent = "No nodes match current filter criteria.";
      viewport.appendChild(emptyText);
      return { nodeCount: 0, edgeCount: 0 };
    }

    const posMap = new Map(nodes.map((n) => [n.id, n]));
    const connectedIds = new Set();
    if (selectedNodeId && posMap.has(selectedNodeId)) {
      connectedIds.add(selectedNodeId);
      edges.forEach((e) => {
        if (e.from === selectedNodeId) connectedIds.add(e.to);
        if (e.to === selectedNodeId) connectedIds.add(e.from);
      });
    }

    edges.forEach((e) => {
      const a = posMap.get(e.from);
      const b = posMap.get(e.to);
      if (!a || !b) return;
      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", a.x);
      line.setAttribute("y1", a.y);
      line.setAttribute("x2", b.x);
      line.setAttribute("y2", b.y);
      let cls = `graph-edge edge-${e.type}`;
      if (selectedNodeId && posMap.has(selectedNodeId)) {
        const isConn = e.from === selectedNodeId || e.to === selectedNodeId;
        cls += isConn ? " highlighted" : " dimmed";
      }
      line.setAttribute("class", cls);
      viewport.appendChild(line);

      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - 4;
      const lbl = document.createElementNS(NS, "text");
      lbl.setAttribute("x", mx);
      lbl.setAttribute("y", my);
      lbl.setAttribute("text-anchor", "middle");
      lbl.setAttribute("class", "graph-edge-label");
      lbl.textContent = e.label;
      viewport.appendChild(lbl);
    });

    nodes.forEach((n) => {
      const g = document.createElementNS(NS, "g");
      let cls = "graph-node";
      if (n.id === selectedNodeId) cls += " selected";
      else if (selectedNodeId && posMap.has(selectedNodeId) && !connectedIds.has(n.id)) cls += " dimmed";
      g.setAttribute("class", cls);
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", `${n.type} node: ${n.fullTitle}`);

      const color = nodeColor(n);
      if (n.type === "document") {
        const rect = document.createElementNS(NS, "rect");
        rect.setAttribute("x", n.x - 16);
        rect.setAttribute("y", n.y - 12);
        rect.setAttribute("width", 32);
        rect.setAttribute("height", 24);
        rect.setAttribute("rx", 7);
        rect.setAttribute("fill", color);
        rect.setAttribute("fill-opacity", "0.18");
        rect.setAttribute("stroke", color);
        g.appendChild(rect);
      } else {
        const circle = document.createElementNS(NS, "circle");
        circle.setAttribute("cx", n.x);
        circle.setAttribute("cy", n.y);
        circle.setAttribute("r", n.type === "claim" ? 18 : 14);
        circle.setAttribute("fill", color);
        circle.setAttribute("fill-opacity", "0.2");
        circle.setAttribute("stroke", color);
        g.appendChild(circle);
      }

      const txt = document.createElementNS(NS, "text");
      txt.setAttribute("x", n.x);
      txt.setAttribute("y", n.y + 28);
      txt.setAttribute("text-anchor", "middle");
      txt.textContent = n.label;
      g.appendChild(txt);

      const handleSelect = (evt) => {
        evt.stopPropagation();
        selectedNodeId = n.id;
        render(investigationId, state, filters, onSelectCallback);
        if (onSelectCallback) onSelectCallback(n, edges, posMap);
      };
      g.addEventListener("click", handleSelect);
      g.addEventListener("keydown", (evt) => {
        if (evt.key === "Enter" || evt.key === " ") {
          evt.preventDefault();
          handleSelect(evt);
        }
      });

      viewport.appendChild(g);
    });

    return { nodeCount: nodes.length, edgeCount: edges.length };
  }

  function bindCanvasInteractions(getParamsFn) {
    const svg = document.getElementById("truthgraph-svg");
    if (!svg || svg.dataset.bound) return;
    svg.dataset.bound = "true";

    svg.addEventListener("mousedown", (e) => {
      if (e.target.closest(".graph-node")) return;
      isDragging = true;
      dragStart = { x: e.clientX - panX, y: e.clientY - panY };
    });
    window.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      panX = e.clientX - dragStart.x;
      panY = e.clientY - dragStart.y;
      const vp = document.getElementById("graph-viewport");
      if (vp) vp.setAttribute("transform", `translate(${panX}, ${panY}) scale(${zoom})`);
    });
    window.addEventListener("mouseup", () => { isDragging = false; });
    svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      zoom = Math.max(0.45, Math.min(2.4, zoom + (e.deltaY < 0 ? 0.12 : -0.12)));
      const vp = document.getElementById("graph-viewport");
      if (vp) vp.setAttribute("transform", `translate(${panX}, ${panY}) scale(${zoom})`);
    }, { passive: false });

    document.getElementById("graph-zoom-in")?.addEventListener("click", () => {
      zoom = Math.min(2.4, zoom + 0.2);
      const { investigationId, state, filters, onSelect } = getParamsFn();
      render(investigationId, state, filters, onSelect);
    });
    document.getElementById("graph-zoom-out")?.addEventListener("click", () => {
      zoom = Math.max(0.45, zoom - 0.2);
      const { investigationId, state, filters, onSelect } = getParamsFn();
      render(investigationId, state, filters, onSelect);
    });
    document.getElementById("graph-reset-btn")?.addEventListener("click", () => {
      zoom = 1;
      panX = 0;
      panY = 0;
      selectedNodeId = null;
      const { investigationId, state, filters, onSelect } = getParamsFn();
      render(investigationId, state, filters, onSelect);
    });
  }

  function resetSelection() {
    selectedNodeId = null;
    zoom = 1;
    panX = 0;
    panY = 0;
  }

  return { render, bindCanvasInteractions, resetSelection, buildGraphData };
})();
