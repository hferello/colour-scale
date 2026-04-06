// Colour Scale Generator — HSB math, scale rendering, theme toggle
const phi = 1.618;
let currentSwatches = [];
let currentView = 'grid';
let contrastBg = '#ffffff';      // background used for WCAG contrast checks
let contrastBgMode = 'white';    // 'white' | 'black' | 'custom'
let lastRenderArgs = null;       // cached so bg changes can re-render without re-evaluating

function hexToHsb(hex) {
  hex = hex.replace('#','');
  if (hex.length === 3) hex = hex.split('').map(c=>c+c).join('');
  const r = parseInt(hex.slice(0,2),16)/255;
  const g = parseInt(hex.slice(2,4),16)/255;
  const b = parseInt(hex.slice(4,6),16)/255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max - min;
  let h = 0;
  if (d) {
    if (max===r) h=(((g-b)/d)%6)*60;
    else if (max===g) h=((b-r)/d+2)*60;
    else h=((r-g)/d+4)*60;
  }
  if (h < 0) h += 360;
  return { h: Math.round(h), s: max ? Math.round(d/max*100) : 0, b: Math.round(max*100) };
}

function hsbToHex(h, s, bv) {
  s = Math.max(0,Math.min(100,s)) / 100;
  bv = Math.max(0,Math.min(100,bv)) / 100;
  h = ((h % 360) + 360) % 360;
  const k = n => (n + h / 60) % 6;
  const f = n => bv - bv * s * Math.max(0, Math.min(k(n), 4 - k(n), 1));
  const toHex = x => Math.round(x * 255).toString(16).padStart(2,'0');
  return '#' + toHex(f(5)) + toHex(f(3)) + toHex(f(1));
}

function hsbToHexRaw(h, s, b) { return hsbToHex(h, s, b); }

// ── WCAG 2.1 contrast utilities ───────────────────────────────────────────────
// Relative luminance per WCAG 2.1 (uses 0.03928 to match the spec exactly)
function hexToLuminance(hex) {
  hex = hex.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const lin = c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hex1, hex2) {
  const l1 = hexToLuminance(hex1);
  const l2 = hexToLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker  = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Returns pass/fail for each WCAG level against the chosen contrast background.
// Gr AA  ≥ 3:1   — SC 1.4.11 non-text contrast (Level AA)
// Gr AAA ≥ 4.5:1 — enhanced graphics / large text
// Tx AA  ≥ 4.5:1 — SC 1.4.3 normal text (Level AA)
// Tx AAA ≥ 7:1   — SC 1.4.6 normal text (Level AAA)
function wcagData(hex) {
  const r = contrastRatio(hex, contrastBg);
  return { ratio: r, grAA: r >= 3, grAAA: r >= 4.5, txAA: r >= 4.5, txAAA: r >= 7 };
}

// Inline style for the small background swatch dot — adds a subtle outline on light colours
// so it stays visible against a light card background
function bgDotStyle() {
  return `background:${contrastBg}${hexToLuminance(contrastBg) > 0.7 ? ';outline:1px solid rgba(128,128,128,0.22);outline-offset:-1px' : ''}`;
}

// Icons for badge prefixes (Tabler outline icons, sized for inline badge use)
const WCAG_GR_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M3 6.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0"/><path d="M2.5 21h8l-4 -7l-4 7"/><path d="M14 3l7 7"/><path d="M14 10l7 -7"/><path d="M14 14h7v7h-7l0 -7"/></svg>`;
const WCAG_TX_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M3 6a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2l0 -12"/><path d="M7 8h10"/><path d="M7 12h10"/><path d="M7 16h10"/></svg>`;

// Full badge row for grid cards (4 badges, pass = green, fail = muted)
function wcagBadgeRowHtml(data) {
  const b = (label, pass) => `<span class="wcag-badge ${pass ? 'pass' : 'fail'}">${label}</span>`;
  return (
    b(`${WCAG_GR_ICON}AA`,  data.grAA)  +
    b(`${WCAG_GR_ICON}AAA`, data.grAAA) +
    b(`${WCAG_TX_ICON}AA`,  data.txAA)  +
    b(`${WCAG_TX_ICON}AAA`, data.txAAA)
  );
}

// Full WCAG section embedded in grid cards (against the chosen contrast background)
function wcagSectionHtml(hex) {
  const d = wcagData(hex);
  return `<div class="wcag-section">
    <div class="wcag-row">
      <span class="wcag-bg-dot-swatch" style="${bgDotStyle()}"></span>
      <span class="wcag-ratio">${d.ratio.toFixed(2)}:1</span>
      <span class="wcag-badges">${wcagBadgeRowHtml(d)}</span>
    </div>
  </div>`;
}

// Compact WCAG cell for list rows (against the chosen contrast background)
function wcagListCellHtml(hex) {
  const d = wcagData(hex);
  const topLevel = d.txAAA ? `${WCAG_TX_ICON}AAA` : d.txAA ? `${WCAG_TX_ICON}AA` : d.grAA ? `${WCAG_GR_ICON}AA` : '—';
  return `<div class="list-wcag">
    <div class="wcag-list-line">
      <span class="wcag-bg-dot-swatch" style="${bgDotStyle()}"></span>
      <span class="wcag-list-ratio">${d.ratio.toFixed(1)}:1</span>
      <span class="wcag-badge ${d.grAA ? 'pass' : 'fail'}">${topLevel}</span>
    </div>
  </div>`;
}

function evalFormula(formula, H, S, B, n, steps) {
  try {
    const fn = new Function('H','S','B','n','steps','phi','Math', `"use strict"; return (${formula});`);
    const result = fn(H, S, B, n, steps, phi, Math);
    return typeof result === 'number' && isFinite(result) ? result : null;
  } catch(e) { return null; }
}

function generate() {
  const H = parseFloat(document.getElementById('baseH').value) || 0;
  const S = parseFloat(document.getElementById('baseS').value) || 100;
  const B = parseFloat(document.getElementById('baseB').value) || 100;
  const steps = parseInt(document.getElementById('stepsNum').value) || 9;
  const fH = document.getElementById('formulaH').value.trim() || 'H';
  const fS = document.getElementById('formulaS').value.trim() || 'S';
  const fB = document.getElementById('formulaB').value.trim() || 'B';

  const errorEl = document.getElementById('errorMsg');
  const swatches = [];

  for (let n = 0; n < steps; n++) {
    const nh = evalFormula(fH, H, S, B, n, steps);
    const ns = evalFormula(fS, H, S, B, n, steps);
    const nb = evalFormula(fB, H, S, B, n, steps);
    if (nh === null || ns === null || nb === null) {
      errorEl.textContent = `Formula error at step ${n}. Check syntax.`;
      errorEl.style.display = 'block';
      return;
    }
    swatches.push({ h: nh, s: ns, b: nb, hex: hsbToHex(nh, ns, nb), n });
  }

  errorEl.style.display = 'none';
  currentSwatches = swatches;
  renderOutput(swatches, H, S, B, fH, fS, fB);
}

function renderOutput(swatches, H, S, B, fH, fS, fB) {
  lastRenderArgs = { swatches, H, S, B, fH, fS, fB };
  const main = document.getElementById('mainOutput');
  main.innerHTML = '';

  const headerDiv = document.createElement('div');
  headerDiv.className = 'scale-header';
  headerDiv.innerHTML = `
    <span class="scale-title">${swatches.length} steps · H=${Math.round(H)}° S=${Math.round(S)}% B=${Math.round(B)}%</span>
    <div class="view-toggle">
      <button class="view-btn ${currentView==='strip'?'active':''}" data-view="strip">strip</button>
      <button class="view-btn ${currentView==='grid'?'active':''}" data-view="grid">grid</button>
      <button class="view-btn ${currentView==='list'?'active':''}" data-view="list">list</button>
    </div>
  `;
  main.appendChild(headerDiv);

  headerDiv.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentView = btn.dataset.view;
      renderOutput(swatches, H, S, B, fH, fS, fB);
    });
  });

  const formulaBox = document.createElement('div');
  formulaBox.className = 'formula-display visible';
  formulaBox.innerHTML = `
    <div class="fd-label">Applied formulas</div>
    <div class="fd-grid">
      <div class="fd-item"><div class="fd-ch">Hue</div><div class="fd-val"><span>${escHtml(fH)}</span></div></div>
      <div class="fd-item"><div class="fd-ch">Saturation</div><div class="fd-val"><span>${escHtml(fS)}</span></div></div>
      <div class="fd-item"><div class="fd-ch">Brightness</div><div class="fd-val"><span>${escHtml(fB)}</span></div></div>
    </div>
  `;
  main.appendChild(formulaBox);

  if (currentView === 'strip') {
    const strip = document.createElement('div');
    strip.className = 'swatches-strip';
    swatches.forEach((sw, i) => {
      const item = document.createElement('div');
      item.className = 'swatch-strip-item';
      item.style.background = sw.hex;
      const sw_d = wcagData(sw.hex);
      const sw_lvl = sw_d.txAAA ? 'Tx·AAA' : sw_d.txAA ? 'Tx·AA' : sw_d.grAA ? 'Gr·AA' : '—';
      item.innerHTML = `<span class="strip-label">${sw.hex.toUpperCase()} · ${sw_d.ratio.toFixed(1)} ${sw_lvl}</span>`;
      item.addEventListener('click', () => copyToClipboard(sw.hex.toUpperCase()));
      strip.appendChild(item);
    });
    main.appendChild(strip);
  } else if (currentView === 'grid') {
    const grid = document.createElement('div');
    grid.className = 'swatches-grid';
    swatches.forEach((sw, i) => {
      const card = document.createElement('div');
      card.className = 'swatch-card';
      card.innerHTML = `
        <div class="color-block" style="background:${sw.hex};"></div>
        <div class="card-info">
          <div class="card-hex">${sw.hex.toUpperCase()}</div>
          <div class="card-hsb">H ${Math.round(sw.h)}° S ${sw.s.toFixed(1)}% B ${sw.b.toFixed(1)}%</div>
          <div class="card-step">step ${i}</div>
        </div>
        ${wcagSectionHtml(sw.hex)}
      `;
      card.addEventListener('click', () => copyToClipboard(sw.hex.toUpperCase()));
      grid.appendChild(card);
    });
    main.appendChild(grid);
  } else {
    const list = document.createElement('div');
    list.className = 'swatches-list';
    const header = document.createElement('div');
    header.className = 'swatch-list-row';
    header.style.cssText = 'background: var(--bg-panel); cursor: default;';
    header.innerHTML = `
      <div></div>
      <div class="list-col tertiary" style="font-size:15px; letter-spacing:0.08em; text-transform:uppercase;">Hex</div>
      <div class="list-col tertiary" style="font-size:15px; letter-spacing:0.08em; text-transform:uppercase;">HSB</div>
      <div class="list-col tertiary" style="font-size:15px; letter-spacing:0.08em; text-transform:uppercase;">Step</div>
      <div class="list-col tertiary" style="font-size:15px; letter-spacing:0.08em; text-transform:uppercase;">WCAG</div>
      <div></div>
    `;
    list.appendChild(header);
    swatches.forEach((sw, i) => {
      const row = document.createElement('div');
      row.className = 'swatch-list-row';
      row.innerHTML = `
        <div class="list-swatch" style="background:${sw.hex};"></div>
        <div class="list-col primary">${sw.hex.toUpperCase()}</div>
        <div class="list-col secondary">H ${Math.round(sw.h)}° · S ${sw.s.toFixed(1)}% · B ${sw.b.toFixed(1)}%</div>
        <div class="list-col tertiary">n = ${i}</div>
        ${wcagListCellHtml(sw.hex)}
        <button class="copy-btn" data-hex="${sw.hex.toUpperCase()}">copy</button>
      `;
      row.querySelector('.copy-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const btn = e.target;
        copyToClipboard(btn.dataset.hex);
        btn.textContent = 'copied';
        btn.classList.add('copied');
        setTimeout(() => { btn.textContent = 'copy'; btn.classList.remove('copied'); }, 1500);
      });
      row.addEventListener('click', () => copyToClipboard(sw.hex.toUpperCase()));
      list.appendChild(row);
    });
    main.appendChild(list);
  }

  const exportRow = document.createElement('div');
  exportRow.className = 'export-row';
  exportRow.innerHTML = `
    <button class="export-btn" id="exportHex">Copy all hex</button>
    <button class="export-btn" id="exportCSS">Copy CSS vars</button>
    <button class="export-btn" id="exportFigma">Copy for Figma</button>
    <button class="export-btn" id="exportJSON">Copy JSON</button>
    <div class="wcag-bg-control">
      <span class="wcag-bg-swatch" style="${bgDotStyle()}"></span>
      <select id="wcagBgSelect">
        <option value="white"${contrastBgMode === 'white' ? ' selected' : ''}>White</option>
        <option value="black"${contrastBgMode === 'black' ? ' selected' : ''}>Black</option>
        <option value="custom"${contrastBgMode === 'custom' ? ' selected' : ''}>Custom</option>
      </select>
      <input type="color" id="wcagBgCustom" value="${contrastBgMode === 'custom' ? contrastBg : '#808080'}"${contrastBgMode !== 'custom' ? ' style="display:none"' : ''}>
    </div>
  `;
  main.appendChild(exportRow);

  document.getElementById('exportHex').addEventListener('click', () => {
    copyToClipboard(swatches.map(s => s.hex.toUpperCase()).join('\n'));
  });
  document.getElementById('exportCSS').addEventListener('click', () => {
    const css = ':root {\n' + swatches.map((s,i) => `  --color-${i+1}: ${s.hex.toUpperCase()};`).join('\n') + '\n}';
    copyToClipboard(css);
  });
  document.getElementById('exportFigma').addEventListener('click', () => {
    const out = swatches.map((s,i) => `${i+1}00: ${s.hex.toUpperCase()}`).join('\n');
    copyToClipboard(out);
  });
  document.getElementById('exportJSON').addEventListener('click', () => {
    const obj = {};
    swatches.forEach((s,i) => { obj[`${(i+1)*100}`] = { hex: s.hex.toUpperCase(), h: Math.round(s.h), s: parseFloat(s.s.toFixed(1)), b: parseFloat(s.b.toFixed(1)) }; });
    copyToClipboard(JSON.stringify(obj, null, 2));
  });

  // Re-render when background changes; state is read from globals so the picker
  // UI restores correctly after each re-render
  document.getElementById('wcagBgSelect').addEventListener('change', function () {
    contrastBgMode = this.value;
    const customInput = document.getElementById('wcagBgCustom');
    if (contrastBgMode === 'white') {
      contrastBg = '#ffffff';
      customInput.style.display = 'none';
    } else if (contrastBgMode === 'black') {
      contrastBg = '#000000';
      customInput.style.display = 'none';
    } else {
      contrastBg = customInput.value;
      customInput.style.display = '';
    }
    const { swatches: s, H: rH, S: rS, B: rB, fH: rfH, fS: rfS, fB: rfB } = lastRenderArgs;
    renderOutput(s, rH, rS, rB, rfH, rfS, rfB);
  });

  document.getElementById('wcagBgCustom').addEventListener('input', function () {
    contrastBg = this.value;
    const { swatches: s, H: rH, S: rS, B: rB, fH: rfH, fS: rfS, fB: rfB } = lastRenderArgs;
    renderOutput(s, rH, rS, rB, rfH, rfS, rfB);
  });
}

function escHtml(str) { return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => showToast('Copied to clipboard'));
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 1800);
}

// Sync colour picker <-> hex input <-> HSB inputs
document.getElementById('colorPicker').addEventListener('input', function() {
  const hex = this.value;
  document.getElementById('colorHex').value = hex.toUpperCase();
  const hsb = hexToHsb(hex);
  document.getElementById('baseH').value = hsb.h;
  document.getElementById('baseS').value = hsb.s;
  document.getElementById('baseB').value = hsb.b;
});

document.getElementById('colorHex').addEventListener('input', function() {
  let val = this.value.trim();
  if (!val.startsWith('#')) val = '#' + val;
  if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
    document.getElementById('colorPicker').value = val;
    const hsb = hexToHsb(val);
    document.getElementById('baseH').value = hsb.h;
    document.getElementById('baseS').value = hsb.s;
    document.getElementById('baseB').value = hsb.b;
  }
});

['baseH','baseS','baseB'].forEach(id => {
  document.getElementById(id).addEventListener('input', () => {
    const h = parseFloat(document.getElementById('baseH').value)||0;
    const s = parseFloat(document.getElementById('baseS').value)||100;
    const b = parseFloat(document.getElementById('baseB').value)||100;
    const hex = hsbToHex(h, s, b);
    document.getElementById('colorPicker').value = hex;
    document.getElementById('colorHex').value = hex.toUpperCase();
  });
});

// Steps sync
document.getElementById('stepsRange').addEventListener('input', function() {
  document.getElementById('stepsNum').value = this.value;
  document.getElementById('stepsHint').textContent = this.value + ' swatches';
});
document.getElementById('stepsNum').addEventListener('input', function() {
  let v = Math.max(3, Math.min(20, parseInt(this.value)||9));
  document.getElementById('stepsRange').value = v;
  document.getElementById('stepsHint').textContent = v + ' swatches';
});

// Presets
document.querySelectorAll('.example-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.getElementById('formulaH').value = pill.dataset.h;
    document.getElementById('formulaS').value = pill.dataset.s;
    document.getElementById('formulaB').value = pill.dataset.b;
    generate();
  });
});

// Generate button
document.getElementById('generateBtn').addEventListener('click', generate);

// Also generate on Enter in formula inputs
['formulaH','formulaS','formulaB'].forEach(id => {
  document.getElementById(id).addEventListener('keydown', e => { if (e.key === 'Enter') generate(); });
});

// Auto-generate on load
generate();

// ── Theme toggle ──────────────────────────────────────────────────────────────
const MOON_SVG = `<svg width="15" height="15" viewBox="0 0 15 15" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M7.5 1.5a6 6 0 1 0 6 6 4.5 4.5 0 0 1-6-6z" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const SUN_SVG = `<svg width="15" height="15" viewBox="0 0 15 15" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <circle cx="7.5" cy="7.5" r="2.5" stroke="currentColor" stroke-width="1.2"/>
  <path d="M7.5 1v1.5M7.5 12.5V14M1 7.5h1.5M12.5 7.5H14M3.05 3.05l1.06 1.06M10.89 10.89l1.06 1.06M10.89 4.11l1.06-1.06M3.05 11.95l1.06-1.06" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;

(function initTheme() {
  const toggle = document.getElementById('themeToggle');
  // Prefer localStorage, then OS preference, then default to dark
  const stored = localStorage.getItem('colour-scale-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initial = stored ?? (prefersDark ? 'dark' : 'light');

  function applyTheme(theme) {
    if (theme === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
      toggle.innerHTML = MOON_SVG; // in light mode, clicking goes to dark → show moon
    } else {
      document.documentElement.removeAttribute('data-theme');
      toggle.innerHTML = SUN_SVG; // in dark mode, clicking goes to light → show sun
    }
    localStorage.setItem('colour-scale-theme', theme);
  }

  toggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  applyTheme(initial);
}());
