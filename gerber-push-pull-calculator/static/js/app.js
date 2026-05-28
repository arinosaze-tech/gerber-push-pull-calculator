const calcData = JSON.parse(document.getElementById("calc-data").textContent);
const form = document.getElementById("calculator-form");

const defaults = {
  l_span: 35,
  l_cantilever: 5,
  beam_spacing: 3,
  g_area: 2.5,
  q_area: 3,
  beam_b: 0.3,
  beam_h: 0.8,
  floor_type: "clt",
  clt_thickness_mm: 160,
  clt_unit_weight: 5,
  d_push_pull: 3,
};

function fmt(value, digits = 2) {
  return Number(value).toLocaleString("fr-FR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function svgEl(name, attrs = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  return el;
}

function add(svg, name, attrs = {}, content = null) {
  const el = svgEl(name, attrs);
  if (content !== null) el.textContent = content;
  svg.appendChild(el);
  return el;
}

function line(svg, attrs) {
  return add(svg, "line", attrs);
}

function path(svg, attrs) {
  return add(svg, "path", attrs);
}

function text(svg, content, attrs) {
  return add(svg, "text", attrs, content);
}

function circle(svg, attrs) {
  return add(svg, "circle", attrs);
}

function rect(svg, attrs) {
  return add(svg, "rect", attrs);
}

function polygon(svg, attrs) {
  return add(svg, "polygon", attrs);
}

function drawDimension(svg, x1, x2, y, label) {
  line(svg, { x1, x2, y1: y, y2: y, stroke: "#8fa1b3", "stroke-width": 1.2 });
  line(svg, { x1, x2: x1, y1: y - 7, y2: y + 7, stroke: "#8fa1b3", "stroke-width": 1.2 });
  line(svg, { x1: x2, x2, y1: y - 7, y2: y + 7, stroke: "#8fa1b3", "stroke-width": 1.2 });
  text(svg, label, {
    x: (x1 + x2) / 2,
    y: y + 21,
    "text-anchor": "middle",
    fill: "#475569",
    "font-size": 15,
    "font-weight": 700,
  });
}

function drawSimpleSupport(svg, x, y, label) {
  polygon(svg, {
    points: `${x},${y} ${x - 18},${y + 30} ${x + 18},${y + 30}`,
    fill: "#fff",
    stroke: "#334155",
    "stroke-width": 3,
  });
  line(svg, { x1: x - 30, x2: x + 30, y1: y + 34, y2: y + 34, stroke: "#334155", "stroke-width": 3 });
  line(svg, { x1: x - 22, x2: x + 22, y1: y + 42, y2: y + 42, stroke: "#94a3b8", "stroke-width": 2 });
  text(svg, label, {
    x,
    y: y + 66,
    "text-anchor": "middle",
    fill: "#17212b",
    "font-size": 18,
    "font-weight": 850,
  });
}

function drawArrow(svg, x1, y1, x2, y2, color, markerId) {
  line(svg, {
    x1,
    y1,
    x2,
    y2,
    stroke: color,
    "stroke-width": 3,
    "marker-end": `url(#${markerId})`,
  });
}

function drawPushPullSupport(svg, x, yTop, yBase, color, label, value, direction) {
  // Vertical strut from beam bottom to triangle tip
  line(svg, { x1: x, x2: x, y1: yTop, y2: yBase, stroke: color, "stroke-width": 4, "stroke-linecap": "round" });
  // Triangle
  polygon(svg, {
    points: `${x},${yBase + 4} ${x - 14},${yBase + 28} ${x + 14},${yBase + 28}`,
    fill: "#ffffff",
    stroke: color,
    "stroke-width": 3,
  });
  // Ground lines
  line(svg, { x1: x - 20, x2: x + 20, y1: yBase + 33, y2: yBase + 33, stroke: "#334155", "stroke-width": 2.5 });
  line(svg, { x1: x - 14, x2: x + 14, y1: yBase + 41, y2: yBase + 41, stroke: "#94a3b8", "stroke-width": 2 });

  // Reaction arrow: "up" = force acts upward on beam (from below)
  //                 "down" = force acts downward on beam (from above)
  if (direction === "up") {
    // Arrow from just below strut going UP to the beam
    drawArrow(svg, x, yTop + 52, x, yTop + 4, color, "arrow-orange");
  } else {
    // Arrow from above beam going DOWN to it
    drawArrow(svg, x, yTop - 52, x, yTop - 4, color, "arrow-orange");
  }

  // Labels below ground
  text(svg, label, {
    x, y: yBase + 56, "text-anchor": "middle", fill: color, "font-size": 13, "font-weight": 850,
  });
  text(svg, `${fmt(Math.abs(value))} kN`, {
    x, y: yBase + 72, "text-anchor": "middle", fill: color, "font-size": 13, "font-weight": 850,
  });
}

function drawDiagram() {
  const svg = document.getElementById("beam-diagram");
  const panel = document.querySelector(".diagram-panel");
  const showStructure = panel.dataset.showStructure === "true";
  const showMoment = panel.dataset.showMoment === "true";
  const { inputs, result } = calcData;

  Array.from(svg.children).forEach((child) => {
    if (child.tagName.toLowerCase() !== "defs") child.remove();
  });

  // ── Layout constants ──────────────────────────────────────────────────────
  const SVG_W = 1100, SVG_H = 700;
  svg.setAttribute("viewBox", `0 0 ${SVG_W} ${SVG_H}`);

  const PAD_L = 72, PAD_R = 48;
  const drawW = SVG_W - PAD_L - PAD_R;
  const totLen = inputs.l_span + inputs.l_cantilever;

  const ax = PAD_L;
  const cx = PAD_L + drawW;
  const bx = ax + drawW * (inputs.l_span / totLen);
  const cScale = (cx - bx) / inputs.l_cantilever;
  const pushX = bx + result.x_push * cScale;
  const pullX = bx + result.x_pull * cScale;

  const BEAM_TOP = 210;
  const BEAM_H   = 18;
  const BEAM_BOT = BEAM_TOP + BEAM_H;
  const beamMid  = BEAM_TOP + BEAM_H / 2;

  // ── Background card ───────────────────────────────────────────────────────
  rect(svg, { x: 0, y: 0, width: SVG_W, height: SVG_H, fill: "#f8fafc" });
  rect(svg, { x: 8, y: 8, width: SVG_W - 16, height: SVG_H - 16, rx: 8, fill: "#ffffff", stroke: "#e2e8f0", "stroke-width": 1 });

  // ── Zone tints ────────────────────────────────────────────────────────────
  rect(svg, { x: ax, y: BEAM_TOP - 90, width: bx - ax, height: SVG_H - (BEAM_TOP - 90) - 16, rx: 0, fill: "rgba(37,99,235,0.03)" });
  rect(svg, { x: bx, y: BEAM_TOP - 90, width: cx - bx, height: SVG_H - (BEAM_TOP - 90) - 16, rx: 0, fill: "rgba(124,58,237,0.04)" });

  // ── Title bar ─────────────────────────────────────────────────────────────
  rect(svg, { x: 8, y: 8, width: SVG_W - 16, height: 44, rx: 8, fill: "#1a4f66" });
  text(svg, "Système structurel — charge continue et appuis Push-Pull", {
    x: SVG_W / 2, y: 35, "text-anchor": "middle", fill: "#ffffff", "font-size": 17, "font-weight": 800,
  });

  // ── Summary chips ─────────────────────────────────────────────────────────
  const chips = [
    { label: `qEd = ${fmt(result.q_design)} kN/m`, col: "#f87171" },
    { label: `R_A = ${fmt(result.r_a_model)} kN`,   col: "#4ade80" },
    { label: `M+ = ${fmt(result.m_pos_max)} kN·m`, col: "#60a5fa" },
    { label: `M− = ${fmt(result.m_console)} kN·m`,  col: "#c084fc" },
    { label: `Push = ${fmt(result.r_push)} kN`,     col: "#fb923c" },
    { label: `Pull = ${fmt(result.r_pull)} kN`,      col: "#a78bfa" },
  ];
  const chipW = (SVG_W - 32) / chips.length;
  chips.forEach((c, i) => {
    const cx2 = 16 + chipW * i + chipW / 2;
    rect(svg, { x: 16 + chipW * i + 4, y: 56, width: chipW - 8, height: 26, rx: 4, fill: "rgba(255,255,255,0.08)", stroke: c.col, "stroke-width": 1 });
    text(svg, c.label, { x: cx2, y: 73, "text-anchor": "middle", fill: c.col, "font-size": 12.5, "font-weight": 800 });
  });

  if (showStructure) {
    // ── Load arrows ───────────────────────────────────────────────────────
    const arrowTop = 105, arrowBot = BEAM_TOP - 2;
    const arrowCount = 20;
    for (let i = 0; i <= arrowCount; i++) {
      const x = ax + (i / arrowCount) * (cx - ax);
      drawArrow(svg, x, arrowTop, x, arrowBot, "#c24135", "arrow-red");
    }
    // Hatching line at top of arrows
    line(svg, { x1: ax, x2: cx, y1: arrowTop, y2: arrowTop, stroke: "#c24135", "stroke-width": 2.5, "stroke-dasharray": "0" });
    text(svg, `qEd = ${fmt(result.q_design)} kN/m  (1.35 G + 1.5 Q)`, {
      x: (ax + cx) / 2, y: arrowTop - 10, "text-anchor": "middle", fill: "#c24135", "font-size": 14, "font-weight": 850,
    });

    // ── Beam rectangle ────────────────────────────────────────────────────
    // Span part
    rect(svg, { x: ax, y: BEAM_TOP, width: bx - ax, height: BEAM_H, fill: "#1f5d78", rx: 0 });
    // Console part (slightly lighter)
    rect(svg, { x: bx, y: BEAM_TOP, width: cx - bx, height: BEAM_H, fill: "#2f7a9a", rx: 0 });
    // Bottom highlight
    line(svg, { x1: ax, x2: cx, y1: BEAM_BOT, y2: BEAM_BOT, stroke: "#8bb3c4", "stroke-width": 1 });

    // ── Gerber hinge at B ─────────────────────────────────────────────────
    // white gap
    rect(svg, { x: bx - 5, y: BEAM_TOP - 2, width: 10, height: BEAM_H + 4, fill: "#f8fafc" });
    circle(svg, { cx: bx, cy: beamMid, r: 10, fill: "#fff", stroke: "#c05621", "stroke-width": 3.5 });
    circle(svg, { cx: bx, cy: beamMid, r: 3.5, fill: "#c05621" });
    text(svg, "Rotule B", { x: bx, y: BEAM_TOP - 16, "text-anchor": "middle", fill: "#c05621", "font-size": 13, "font-weight": 850 });

    // ── Labels A, C ───────────────────────────────────────────────────────
    text(svg, "C", { x: cx + 14, y: beamMid + 5, "text-anchor": "start", fill: "#17212b", "font-size": 16, "font-weight": 850 });

    // ── Support A (simple) ────────────────────────────────────────────────
    drawSimpleSupport(svg, ax, BEAM_BOT, "A");

    // ── Reaction R_A (offset right of support triangle) ──────────────────
    const raX = ax + 36;
    drawArrow(svg, raX, BEAM_BOT + 78, raX, BEAM_BOT + 2, "#15803d", "arrow-green");
    text(svg, `R_A = ${fmt(result.r_a_model)} kN`, {
      x: raX + 8, y: BEAM_BOT + 82, "text-anchor": "start", fill: "#15803d", "font-size": 13, "font-weight": 850,
    });

    // ── Push-Pull supports ────────────────────────────────────────────────
    const pushDir = result.r_push >= 0 ? "up" : "down";
    const pullDir = result.r_pull >= 0 ? "up" : "down";
    drawPushPullSupport(svg, pushX, BEAM_BOT, BEAM_BOT + 72, "#c05621", "Push", result.r_push, pushDir);
    drawPushPullSupport(svg, pullX, BEAM_BOT, BEAM_BOT + 72, "#7c3aed", "Pull", result.r_pull, pullDir);

    // ── Zone labels ───────────────────────────────────────────────────────
    text(svg, "Travée suspendue — simplement appuyée", {
      x: (ax + bx) / 2, y: beamMid + 5, "text-anchor": "middle", fill: "#dbeafe", "font-size": 12, "font-weight": 800,
    });
    text(svg, "Console porteuse", {
      x: (bx + cx) / 2, y: beamMid + 5, "text-anchor": "middle", fill: "#ede9fe", "font-size": 12, "font-weight": 800,
    });

    // ── Dimension lines ───────────────────────────────────────────────────
    // Push/pull labels end at approximately BEAM_BOT + 72 + 72 = BEAM_BOT + 144
    const dimY1 = BEAM_BOT + 162;
    const dimY2 = dimY1 + 40;
    const dimY3 = dimY2 + 36;
    drawDimension(svg, ax, bx, dimY1, `L_span = ${fmt(inputs.l_span, 1)} m`);
    drawDimension(svg, bx, cx, dimY2, `L_console = ${fmt(inputs.l_cantilever, 1)} m`);
    if (Math.abs(pullX - pushX) > 20) {
      drawDimension(svg, pushX, pullX, dimY3, `d = ${fmt(result.d_push_pull, 1)} m`);
    }
  }

  // ── BMD ───────────────────────────────────────────────────────────────────
  if (showMoment) {
    const bmdBase = SVG_H - 88;    // baseline; span parabola goes DOWN below this
    const BMD_MAX_PX = 52;         // max pixel depth for scaled moment curves
    const mMax = Math.max(result.m_pos_max, result.m_console, 1);
    const scM = BMD_MAX_PX / mMax;

    // Baseline
    line(svg, { x1: ax, x2: cx, y1: bmdBase, y2: bmdBase, stroke: "#94a3b8", "stroke-width": 1.4 });
    // "DMF" label
    text(svg, "D.M.F.", { x: ax - 8, y: bmdBase + 5, "text-anchor": "end", fill: "#64748b", "font-size": 11, "font-weight": 800 });

    // Span parabola — sagging (positive), points BELOW baseline
    const N_SPAN = 80;
    const spanPts = [];
    for (let i = 0; i <= N_SPAN; i++) {
      const t = i / N_SPAN;
      const xi = ax + t * (bx - ax);
      const mi = result.m_pos_max * 4 * t * (1 - t);
      const yi = bmdBase + mi * scM;        // below baseline
      spanPts.push(`${xi.toFixed(1)},${yi.toFixed(1)}`);
    }
    const spanPolyline = `${ax},${bmdBase} ` + spanPts.join(" ") + ` ${bx},${bmdBase}`;
    add(svg, "polygon", { points: spanPolyline, fill: "rgba(37,99,235,0.13)", stroke: "none" });
    add(svg, "polyline", { points: spanPts.join(" "), fill: "none", stroke: "#2563eb", "stroke-width": 2.5, "stroke-linejoin": "round" });

    // Console parabola — hogging (negative), points ABOVE baseline
    const N_CON = 60;
    const conPts = [];
    for (let i = 0; i <= N_CON; i++) {
      const t = i / N_CON;
      const xi = bx + t * (cx - bx);
      // Free end at bx (t=0) → M=0; fixed end at cx (t=1) → M=m_console
      const mi = result.m_console * t * t;
      const yi = bmdBase - mi * scM;        // above baseline
      conPts.push(`${xi.toFixed(1)},${yi.toFixed(1)}`);
    }
    const conPolyline = `${bx},${bmdBase} ` + conPts.join(" ") + ` ${cx},${bmdBase}`;
    add(svg, "polygon", { points: conPolyline, fill: "rgba(124,58,237,0.11)", stroke: "none" });
    add(svg, "polyline", { points: conPts.join(" "), fill: "none", stroke: "#7c3aed", "stroke-width": 2.5, "stroke-linejoin": "round" });

    // Peak marker — span
    const peakSpanX = (ax + bx) / 2;
    const peakSpanY = bmdBase + result.m_pos_max * scM;
    line(svg, { x1: peakSpanX, x2: peakSpanX, y1: bmdBase, y2: peakSpanY, stroke: "#2563eb", "stroke-width": 1.2, "stroke-dasharray": "4 3" });
    circle(svg, { cx: peakSpanX, cy: peakSpanY, r: 5, fill: "#2563eb" });
    text(svg, `M+ = ${fmt(result.m_pos_max)} kN·m`, {
      x: peakSpanX, y: peakSpanY + 18, "text-anchor": "middle", fill: "#2563eb", "font-size": 13, "font-weight": 850,
    });

    // Peak marker — console (at free end = cx)
    const peakConY = bmdBase - result.m_console * scM;
    line(svg, { x1: cx, x2: cx, y1: bmdBase, y2: peakConY, stroke: "#7c3aed", "stroke-width": 1.2, "stroke-dasharray": "4 3" });
    circle(svg, { cx, cy: peakConY, r: 5, fill: "#7c3aed" });
    text(svg, `M− = ${fmt(result.m_console)} kN·m`, {
      x: cx - 8, y: peakConY - 10, "text-anchor": "end", fill: "#7c3aed", "font-size": 13, "font-weight": 850,
    });
  }
}

function updateTotalPreview() {
  const lSpan = Number(form.elements.l_span.value || 0);
  const lCantilever = Number(form.elements.l_cantilever.value || 0);
  document.getElementById("l-total").value = (lSpan + lCantilever).toFixed(2);
}

document.getElementById("reset-button").addEventListener("click", () => {
  Object.entries(defaults).forEach(([key, value]) => {
    form.elements[key].value = value;
  });
  form.elements.show_structure.checked = true;
  form.elements.show_moment.checked = true;
  form.elements.show_check.checked = true;
  updateTotalPreview();
});

document.getElementById("json-export").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(calcData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "calcul-travee-console-push-pull.json";
  anchor.click();
  URL.revokeObjectURL(url);
});

document.getElementById("pdf-export").addEventListener("click", () => {
  window.print();
});

["l_span", "l_cantilever"].forEach((name) => {
  form.elements[name].addEventListener("input", updateTotalPreview);
});

drawDiagram();
updateTotalPreview();

document.getElementById("ps-predim-form").addEventListener("submit", async function (e) {
  e.preventDefault();
  const L   = parseFloat(document.getElementById("ps-l").value);
  const wEd = parseFloat(document.getElementById("ps-wed").value);
  const fck = parseFloat(document.getElementById("ps-fck").value);

  let data;
  try {
    const resp = await fetch("/predim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ L, w_Ed: wEd, f_ck: fck }),
    });
    data = await resp.json();
  } catch (_) {
    data = { error: "Erreur réseau" };
  }

  const dl          = document.getElementById("ps-predim-results");
  const placeholder = document.getElementById("ps-placeholder");

  if (data.error) {
    dl.innerHTML = `<div class="ps-alert">${data.error}</div>`;
  } else {
    const sc = data.stress_ok ? "ps-status-ok" : "ps-status-warn";
    const sl = data.stress_ok ? "OK" : "À vérifier";
    dl.innerHTML = [
      `<div><dt>Hauteur h</dt><dd>${fmt(data.h * 100, 0)} cm</dd></div>`,
      `<div><dt>Largeur b</dt><dd>${fmt(data.b * 100, 0)} cm</dd></div>`,
      `<div><dt>Moment M<sub>Ed</sub></dt><dd>${fmt(data.M_Ed)} kN·m</dd></div>`,
      `<div><dt>Force initiale P₀</dt><dd>${fmt(data.P0)} kN</dd></div>`,
      `<div><dt>Excentricité e</dt><dd>${fmt(data.e * 100, 1)} cm</dd></div>`,
      `<div><dt>Torons T15.7</dt><dd>${data.n_strands} × 140 mm²</dd></div>`,
      `<div><dt>Aire torons A<sub>p</sub></dt><dd>${data.A_p_actual} mm²</dd></div>`,
      `<div><dt>σ fibre supérieure</dt><dd class="${sc}">${fmt(data.sigma_top)} MPa</dd></div>`,
      `<div><dt>σ fibre inférieure</dt><dd class="${sc}">${fmt(data.sigma_bot)} MPa</dd></div>`,
      `<div><dt>Béton</dt><dd>${data.concrete}</dd></div>`,
      `<div><dt>Vérification contraintes</dt><dd class="${sc}">${sl}</dd></div>`,
    ].join("");
    if (data.warnings.length) {
      dl.innerHTML += `<div class="ps-alert">${data.warnings.join("<br>")}</div>`;
    }
  }

  dl.hidden = false;
  if (placeholder) placeholder.hidden = true;
});
