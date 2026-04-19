import { useState, useCallback, useRef, useEffect } from "react";

// ── Digital Root logic ────────────────────────────────────────────────────────

function dr(n, base) {
  if (n === 0) return 0;
  const r = n % base;
  return r === 0 ? base : r;
}

function nextRow(row, base) {
  if (row.length <= 1) return [];
  return row.slice(0, -1).map((v, i) => dr(v + row[i + 1], base));
}

function nextRowFixed(row, base) {
  const padded = [...row, base];
  return row.map((v, i) => dr(v + padded[i + 1], base));
}

function generateCA(seed, maxRows, base, fixedWidth = false) {
  const rows = [seed];
  let current = seed;
  for (let i = 1; i < maxRows; i++) {
    if (fixedWidth) {
      current = nextRowFixed(current, base);
    } else {
      if (current.length <= 1) break;
      current = nextRow(current, base);
    }
    rows.push(current);
  }
  return rows;
}

// ── Special digits & density ──────────────────────────────────────────────────

function getSpecialDigits(base) {
  if (base % 3 === 0) {
    const third = base / 3;
    return new Set([third, 2 * third, base]);
  }
  const approxThird = Math.round(base / 3);
  const approxTwoThird = Math.round((2 * base) / 3);
  return new Set([approxThird, approxTwoThird, base]);
}

function densitySpecial(row, specialSet) {
  if (!row.length) return 0;
  return row.filter((v) => specialSet.has(v)).length / row.length;
}

function computeGlobalDensity(rows, specialSet) {
  let totalSpecial = 0;
  let totalCells = 0;
  rows.forEach((row) => {
    row.forEach((v) => {
      if (specialSet.has(v)) totalSpecial++;
      totalCells++;
    });
  });
  return totalCells > 0 ? totalSpecial / totalCells : 0;
}

function detectPeriod(rows) {
  const check = rows.slice(-20).map((r) => r.join(","));
  for (let i = check.length - 1; i >= 1; i--) {
    for (let j = i - 1; j >= 0; j--) {
      if (check[i] === check[j]) return i - j;
    }
  }
  return null;
}

// Runs CA to cycle detection, returns density of the attractor cycle only.
function computeSteadyStateDensity(seed, base, maxRows = 400) {
  const specialDigits = getSpecialDigits(base);
  const rows = [[...seed]];
  const keyToIndex = new Map([[seed.join(","), 0]]);

  for (let i = 1; i < maxRows; i++) {
    const next = nextRowFixed(rows[i - 1], base);
    const key = next.join(",");
    if (keyToIndex.has(key)) {
      // Cycle: rows[cycleStart … i-1] is one full period
      return computeGlobalDensity(rows.slice(keyToIndex.get(key)), specialDigits);
    }
    keyToIndex.set(key, i);
    rows.push(next);
  }
  // Cycle not found within budget — use tail as proxy
  return computeGlobalDensity(rows.slice(-40), specialDigits);
}

// ── Mod-3 coset grouping ──────────────────────────────────────────────────────

function getMod3Group(val, base) {
  if (val === base) return 0;
  return val % 3;
}

// ── Color helpers ─────────────────────────────────────────────────────────────

function generateColors(base) {
  const colors = [null];
  for (let i = 1; i <= base; i++) {
    const hue = ((i - 1) / base) * 360;
    colors.push(`hsl(${hue}, 70%, 55%)`);
  }
  return colors;
}

const MOD3_COLORS = ["#cc2244", "#5599ff", "#ffaa00"];
const MOD3_LABELS = ["0 mod 3 (coset 0: 3,6,9…)", "1 mod 3 (coset 1: 1,4,7…)", "2 mod 3 (coset 2: 2,5,8…)"];

// ── Seed generators ───────────────────────────────────────────────────────────

function generateSequentialSeed(base, length = 12) {
  return Array.from({ length }, (_, i) => (i % base) + 1);
}

function generatePrimeSeed(base, length = 12) {
  const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];
  return primes.slice(0, length).map((p) => dr(p, base));
}

function generateFibSeed(base, length = 12) {
  const fib = [1, 1];
  for (let i = 2; i < length; i++) fib.push(fib[i - 1] + fib[i - 2]);
  return fib.slice(0, length).map((f) => dr(f, base));
}

function generateRandomSeed(base, length = 12) {
  return Array.from({ length }, () => Math.floor(Math.random() * base) + 1);
}

function parseAndRepeatSeed(pattern, base, targetLength) {
  let parsed = [];
  if (pattern.includes(",")) {
    parsed = pattern
      .split(",")
      .map((s) => parseInt(s.trim()))
      .filter((n) => !isNaN(n) && n >= 1 && n <= base);
  } else if (pattern.includes(" ")) {
    parsed = pattern
      .split(/\s+/)
      .map((s) => parseInt(s.trim()))
      .filter((n) => !isNaN(n) && n >= 1 && n <= base);
  } else {
    parsed = pattern
      .split("")
      .map((s) => parseInt(s))
      .filter((n) => !isNaN(n) && n >= 1 && n <= base);
  }
  if (parsed.length === 0) return [];
  return Array.from({ length: targetLength }, (_, i) => parsed[i % parsed.length]);
}

// ── Digit display helpers ─────────────────────────────────────────────────────

function digitChar(val, base) {
  // For bases ≤ 9, single char. For larger bases show 2-digit padded.
  if (base <= 9) return String(val);
  return val < 10 ? `${val}` : String(val);
}

function digitWidth(base) {
  return base <= 9 ? "1ch" : "2ch";
}

// ── Colored Digit Span ────────────────────────────────────────────────────────

function DigitSpan({ val, base, showMod3, colors, specialDigits, charWidth }) {
  let color;
  if (showMod3) {
    color = MOD3_COLORS[getMod3Group(val, base)];
  } else {
    color = colors[val] || "#888";
  }
  const isSpecial = specialDigits.has(val);
  return (
    <span
      style={{
        color,
        display: "inline-block",
        width: charWidth,
        textAlign: "center",
        fontWeight: isSpecial ? 900 : 400,
        textShadow: isSpecial && !showMod3 ? `0 0 8px ${color}` : "none",
      }}
    >
      {digitChar(val, base)}
    </span>
  );
}

// ── Text Readout ──────────────────────────────────────────────────────────────
// Every other row (even index 0,2,4…) is padded on both ends with the base value.
// Odd rows are indented by one digit-width on each side.

function TextReadout({ rows, base, showMod3, colors, specialDigits, altPadding, maxDisplay }) {
  const cw = digitWidth(base);
  const displayRows = rows.slice(0, maxDisplay);
  const padVal = base; // the pad digit is the base value itself (e.g. 9 for DR9)

  return (
    <div
      style={{
        fontFamily: "'Courier New', monospace",
        fontSize: 13,
        lineHeight: "1.55",
        overflowX: "auto",
        overflowY: "auto",
        maxHeight: 420,
        background: "#050508",
        border: "1px solid #1a1a2e",
        padding: "10px 14px",
        borderRadius: 2,
        userSelect: "text",
      }}
    >
      {displayRows.map((row, ri) => {
        const isPaddedRow = altPadding && ri % 2 === 0;
        return (
          <div key={ri} style={{ display: "flex", alignItems: "baseline", lineHeight: "1.55" }}>
            {/* Left side */}
            {altPadding ? (
              isPaddedRow ? (
                <DigitSpan
                  val={padVal}
                  base={base}
                  showMod3={showMod3}
                  colors={colors}
                  specialDigits={specialDigits}
                  charWidth={cw}
                />
              ) : (
                <span style={{ display: "inline-block", width: cw }} />
              )
            ) : null}

            {/* Row digits */}
            {row.map((val, ci) => (
              <DigitSpan
                key={ci}
                val={val}
                base={base}
                showMod3={showMod3}
                colors={colors}
                specialDigits={specialDigits}
                charWidth={cw}
              />
            ))}

            {/* Right side */}
            {altPadding ? (
              isPaddedRow ? (
                <DigitSpan
                  val={padVal}
                  base={base}
                  showMod3={showMod3}
                  colors={colors}
                  specialDigits={specialDigits}
                  charWidth={cw}
                />
              ) : (
                <span style={{ display: "inline-block", width: cw }} />
              )
            ) : null}

            {/* Row index label */}
            <span style={{ marginLeft: 10, fontSize: 9, color: "#2a2a3a" }}>
              {ri}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Canvas Visualization ──────────────────────────────────────────────────────

function CascadeCanvas({ rows, cellSize, colors, specialDigits, showMod3, base }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !rows.length) return;
    const maxW = Math.max(...rows.map((r) => r.length));
    canvas.width = maxW * cellSize;
    canvas.height = rows.length * cellSize;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    rows.forEach((row, ri) => {
      row.forEach((val, ci) => {
        const x = ci * cellSize;
        const y = ri * cellSize;
        const special = specialDigits.has(val);

        if (showMod3) {
          ctx.fillStyle = MOD3_COLORS[getMod3Group(val, base)];
        } else {
          ctx.fillStyle = colors[val] || "#888";
        }
        ctx.fillRect(x, y, cellSize - 1, cellSize - 1);

        if (special && !showMod3) {
          ctx.strokeStyle = "rgba(255,255,255,0.5)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 1, y + 1, cellSize - 3, cellSize - 3);
        }

        if (cellSize >= 12 && !showMod3) {
          ctx.fillStyle = "rgba(0,0,0,0.75)";
          ctx.font = `bold ${Math.floor(cellSize * 0.55)}px monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(val), x + cellSize / 2, y + cellSize / 2);
        }
      });
    });
  }, [rows, cellSize, colors, specialDigits, showMod3, base]);

  if (!rows.length) return <div style={{ color: "#555", padding: 32, textAlign: "center" }}>Enter a valid seed</div>;
  return (
    <canvas
      ref={canvasRef}
      style={{ display: "block", imageRendering: "pixelated" }}
    />
  );
}

// ── Toggle button ─────────────────────────────────────────────────────────────

function Toggle({ label, active, onToggle, accent = "#ff3366" }) {
  return (
    <button
      onClick={onToggle}
      style={{
        background: active ? accent : "transparent",
        border: `1px solid ${active ? accent : "#333"}`,
        color: active ? "#000" : "#666",
        padding: "6px 12px",
        fontSize: 10,
        fontFamily: "inherit",
        cursor: "pointer",
        borderRadius: 2,
        letterSpacing: "0.1em",
        fontWeight: active ? 900 : 400,
      }}
    >
      {label}
    </button>
  );
}

// ── Section label ─────────────────────────────────────────────────────────────

function SectionLabel({ children }) {
  return (
    <div style={{ fontSize: 10, color: "#888", letterSpacing: "0.12em", marginBottom: 8 }}>
      {children}
    </div>
  );
}

// ── Number input ──────────────────────────────────────────────────────────────

function NumInput({ label, value, onChange, min, max, width = 70 }) {
  return (
    <div>
      <label style={{ display: "block", fontSize: 10, color: "#888", marginBottom: 4, letterSpacing: "0.1em" }}>
        {label}
      </label>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          background: "#0a0a0f",
          border: "1px solid #333",
          color: "#fff",
          padding: "6px 10px",
          fontSize: 14,
          fontFamily: "inherit",
          borderRadius: 2,
          width,
        }}
      />
    </div>
  );
}

// ── Histogram utilities ───────────────────────────────────────────────────────

const HIST_BINS = 60;

function buildHistogram(densities) {
  const bins = new Array(HIST_BINS).fill(0);
  densities.forEach((d) => {
    bins[Math.min(Math.floor(d * HIST_BINS), HIST_BINS - 1)]++;
  });
  return bins;
}

function smoothBins(bins, w = 1) {
  return bins.map((_, i) => {
    let s = 0, n = 0;
    for (let j = i - w; j <= i + w; j++) {
      if (j >= 0 && j < bins.length) { s += bins[j]; n++; }
    }
    return s / n;
  });
}

function findPeaks(smoothed, rawBins, minFrac = 0.04) {
  const maxV = Math.max(...rawBins);
  const threshold = maxV * minFrac;
  const peaks = [];
  for (let i = 1; i < smoothed.length - 1; i++) {
    if (
      smoothed[i] > smoothed[i - 1] &&
      smoothed[i] > smoothed[i + 1] &&
      rawBins[i] >= threshold
    ) {
      peaks.push({ bin: i, density: (i + 0.5) / HIST_BINS, count: rawBins[i] });
    }
  }
  return peaks.sort((a, b) => b.count - a.count);
}

// ── Attractor Histogram (SVG) ─────────────────────────────────────────────────

// REFS built dynamically inside AttractorHistogram based on current base

function AttractorHistogram({ densities, base }) {
  const bins   = buildHistogram(densities);
  const smooth = smoothBins(bins, 2);
  const peaks  = findPeaks(smooth, bins);
  const maxC   = Math.max(...bins, 1);
  const total  = densities.length;

  // ρ₁ ≈ 0.350 (empirical primary sub-attractor); halving cascade: ρ₁ → ρ₁/2 → ρ₁/4
  const rho1  = 0.350;
  const REFS  = [
    { d: 3 / base,    label: `3/${base}`,  color: "#ffcc00", dash: "5,3" },
    { d: rho1,        label: "ρ₁≈0.35",   color: "#aa77ff", dash: "3,3" },
    { d: rho1 / 2,    label: "ρ₁/2",      color: "#ff6699", dash: "2,4" },
    { d: rho1 / 4,    label: "ρ₁/4",      color: "#ff3355", dash: "1,5" },
  ];

  const W = 600, H = 210;
  const pL = 46, pR = 14, pT = 24, pB = 36;
  const cW = W - pL - pR;
  const cH = H - pT - pB;
  const bW = cW / HIST_BINS;

  const px  = (d)  => pL + d * cW;         // density → svg x
  const bx  = (i)  => pL + (i / HIST_BINS) * cW;
  const by  = (c)  => pT + cH - (c / maxC) * cH;
  const bh  = (c)  => (c / maxC) * cH;

  // x-axis tick positions
  const xTicks = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];

  // Mean & std dev for annotation
  const mean = densities.reduce((a, v) => a + v, 0) / total;
  const std  = Math.sqrt(densities.reduce((a, v) => a + (v - mean) ** 2, 0) / total);

  return (
    <div>
      <svg
        width="100%"
        viewBox={`0 0 ${W} ${H}`}
        style={{ display: "block", fontFamily: "Courier New, monospace" }}
      >
        {/* Chart background */}
        <rect x={pL} y={pT} width={cW} height={cH} fill="#050508" />

        {/* Horizontal grid */}
        {[0.25, 0.5, 0.75, 1.0].map((f) => (
          <line
            key={f}
            x1={pL} y1={pT + cH - f * cH}
            x2={pL + cW} y2={pT + cH - f * cH}
            stroke="#141420" strokeWidth={1}
          />
        ))}

        {/* Bars */}
        {bins.map((c, i) => {
          if (c === 0) return null;
          const density = (i + 0.5) / HIST_BINS;
          const hue = (1 - density) * 220; // blue→green→red
          return (
            <rect
              key={i}
              x={bx(i)} y={by(c)}
              width={Math.max(bW - 0.8, 0.8)} height={bh(c)}
              fill={`hsl(${hue},70%,52%)`}
              opacity={0.9}
            />
          );
        })}

        {/* Reference lines */}
        {REFS.map((r) => (
          <g key={r.label}>
            <line
              x1={px(r.d)} y1={pT}
              x2={px(r.d)} y2={pT + cH}
              stroke={r.color} strokeWidth={1.5} strokeDasharray={r.dash}
            />
            <text x={px(r.d) + 3} y={pT + 11} fill={r.color} fontSize={8}>
              {r.label}
            </text>
          </g>
        ))}

        {/* Peak markers */}
        {peaks.slice(0, 6).map((p) => (
          <circle
            key={p.bin}
            cx={bx(p.bin) + bW / 2}
            cy={by(p.count) - 5}
            r={3.5}
            fill="#fff"
            opacity={0.85}
          />
        ))}

        {/* X axis */}
        <line x1={pL} y1={pT + cH} x2={pL + cW} y2={pT + cH} stroke="#333" strokeWidth={1} />
        {xTicks.map((v) => (
          <g key={v}>
            <line
              x1={px(v)} y1={pT + cH}
              x2={px(v)} y2={pT + cH + 4}
              stroke="#333" strokeWidth={1}
            />
            <text x={px(v)} y={H - pB + 16} textAnchor="middle" fill="#444" fontSize={7}>
              {v === 0 ? "0" : v.toFixed(1)}
            </text>
          </g>
        ))}

        {/* Y axis */}
        <line x1={pL} y1={pT} x2={pL} y2={pT + cH} stroke="#333" strokeWidth={1} />
        <text x={pL - 4} y={pT + cH} textAnchor="end" fill="#333" fontSize={7}>0</text>
        <text x={pL - 4} y={pT + 4} textAnchor="end" fill="#333" fontSize={7}>{maxC}</text>

        {/* Stats annotation */}
        <text x={pL + cW - 2} y={pT + 11} textAnchor="end" fill="#444" fontSize={8}>
          {`μ=${mean.toFixed(4)}  σ=${std.toFixed(4)}  n=${total}`}
        </text>
      </svg>

      {/* Detected peaks */}
      {peaks.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 8, fontSize: 10 }}>
          <span style={{ color: "#444" }}>PEAKS:</span>
          {peaks.slice(0, 8).map((p, i) => (
            <span key={i} style={{ color: "#fff" }}>
              ρ={p.density.toFixed(3)}{" "}
              <span style={{ color: "#555" }}>({((p.count / total) * 100).toFixed(1)}%)</span>
            </span>
          ))}
        </div>
      )}

      {/* Interpretation hint */}
      <div style={{ marginTop: 10, fontSize: 9, color: "#2a2a3a", lineHeight: 1.7 }}>
        Single peak near 1/3 → single attractor &nbsp;·&nbsp;
        Multiple peaks → basin hierarchy &nbsp;·&nbsp;
        White dots = detected local maxima
      </div>
    </div>
  );
}

// ── Attractor Analysis Panel ──────────────────────────────────────────────────

function AttractorAnalysisPanel({ base }) {
  const [seedCount, setSeedCount] = useState(2000);
  const [minLen,    setMinLen   ] = useState(4);
  const [maxLen,    setMaxLen   ] = useState(18);
  const [densities, setDensities] = useState([]);
  const [running,   setRunning  ] = useState(false);
  const [breakdown, setBreakdown] = useState(null);

  const runAnalysis = useCallback(() => {
    setRunning(true);
    const results = { random: [], coset0: [], coset1: [], coset2: [] };

    // ── 1. Random seeds ──────────────────────────────────────────────────────
    for (let i = 0; i < seedCount; i++) {
      const len  = minLen + Math.floor(Math.random() * (maxLen - minLen + 1));
      const seed = Array.from({ length: len }, () => Math.floor(Math.random() * base) + 1);
      results.random.push(computeSteadyStateDensity(seed, base));
    }

    // ── 2. Coset-pure seeds (full base-aware cosets via getMod3Group) ───────────
    const allDigits = Array.from({ length: base }, (_, i) => i + 1);
    const cosets    = [0, 1, 2].map((c) => allDigits.filter((v) => getMod3Group(v, base) === c));
    const cosetKeys = ["coset0", "coset1", "coset2"];
    cosets.forEach((coset, ci) => {
      if (!coset.length) return;
      for (let len = minLen; len <= Math.min(maxLen, 14); len++) {
        for (let k = 0; k < 30; k++) {
          const seed = Array.from({ length: len }, () => coset[Math.floor(Math.random() * coset.length)]);
          results[cosetKeys[ci]].push(computeSteadyStateDensity(seed, base));
        }
      }
    });

    // ── 3. Single-value seeds (each digit repeated) ──────────────────────────
    for (let v = 1; v <= base; v++) {
      for (let len = minLen; len <= Math.min(maxLen, 16); len++) {
        const seed = Array(len).fill(v);
        results.random.push(computeSteadyStateDensity(seed, base));
      }
    }

    const all = [
      ...results.random,
      ...results.coset0,
      ...results.coset1,
      ...results.coset2,
    ];
    setDensities(all);
    setBreakdown(results);
    setRunning(false);
  }, [base, seedCount, minLen, maxLen]);

  return (
    <div
      style={{
        background: "#111118",
        border: "1px solid #222",
        padding: 16,
        borderRadius: 4,
        marginBottom: 16,
      }}
    >
      <SectionLabel>ATTRACTOR ANALYSIS · STEADY-STATE DENSITY DISTRIBUTION</SectionLabel>

      {/* Controls */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", marginBottom: 14 }}>
        <NumInput label="RANDOM SEEDS" value={seedCount} onChange={setSeedCount} min={100} max={10000} width={80} />
        <NumInput label="MIN LEN"      value={minLen}    onChange={setMinLen}    min={2}   max={30}    width={58} />
        <NumInput label="MAX LEN"      value={maxLen}    onChange={setMaxLen}    min={4}   max={50}    width={58} />

        <button
          onClick={runAnalysis}
          disabled={running}
          style={{
            background: running ? "#1a1a1a" : "#ff3366",
            border: "none",
            color: running ? "#555" : "#000",
            padding: "8px 18px",
            fontSize: 11,
            fontFamily: "inherit",
            cursor: running ? "not-allowed" : "pointer",
            borderRadius: 2,
            letterSpacing: "0.1em",
            fontWeight: 900,
          }}
        >
          {running ? "RUNNING…" : "RUN ANALYSIS"}
        </button>

        {densities.length > 0 && (
          <span style={{ fontSize: 10, color: "#444" }}>
            {densities.length} seeds · DR{base} base
          </span>
        )}
      </div>

      {/* Histogram or placeholder */}
      {densities.length > 0 ? (
        <>
          <AttractorHistogram densities={densities} base={base} />

          {/* Coset breakdown */}
          {breakdown && (() => {
            const allD = Array.from({ length: base }, (_, i) => i + 1);
            const cosetDigits = [0, 1, 2].map((c) => allD.filter((v) => getMod3Group(v, base) === c));
            const cosetLabel  = (c) => {
              const d = cosetDigits[c];
              const shown = d.slice(0, 5).join(",");
              return `Coset ${c} (${shown}${d.length > 5 ? "…" : ""})`;
            };
            return (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginTop: 14 }}>
              {[
                { key: "random", label: "Random",      color: "#888"         },
                { key: "coset0", label: cosetLabel(0), color: MOD3_COLORS[0] },
                { key: "coset1", label: cosetLabel(1), color: MOD3_COLORS[1] },
                { key: "coset2", label: cosetLabel(2), color: MOD3_COLORS[2] },
              ].map(({ key, label, color }) => {
                const arr = breakdown[key];
                if (!arr.length) return null;
                const mean = arr.reduce((a, v) => a + v, 0) / arr.length;
                return (
                  <div key={key} style={{ fontSize: 10 }}>
                    <span style={{ color, marginRight: 6 }}>■</span>
                    <span style={{ color: "#666" }}>{label}</span>
                    <span style={{ color: "#888", marginLeft: 8 }}>
                      μ={mean.toFixed(4)}
                    </span>
                    <span style={{ color: "#444", marginLeft: 6 }}>
                      (n={arr.length})
                    </span>
                  </div>
                );
              })}
            </div>
            );
          })()}
        </>
      ) : (
        <div
          style={{
            color: "#2a2a3a",
            padding: "36px",
            textAlign: "center",
            fontSize: 11,
            border: "1px dashed #1a1a2e",
          }}
        >
          Click RUN ANALYSIS to sample steady-state densities across many initial conditions.
          <br />
          <span style={{ color: "#222", fontSize: 9 }}>
            Seeds include: random · coset-pure · single-value repeats
          </span>
        </div>
      )}

      <div style={{ fontSize: 9, color: "#222", marginTop: 8, lineHeight: 1.6 }}>
        Method: run fixed-width DR{base} CA, detect attractor cycle via row-hash, compute density inside cycle only.
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

const AVAILABLE_BASES = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 24];
const COMPARISON_BASES = [6, 7, 8, 9, 10, 11, 12];

const PRESETS = [
  { label: "1,9", pattern: "1,9" },
  { label: "1,2,3…9", pattern: "1,2,3,4,5,6,7,8,9" },
  { label: "3,6,9", pattern: "3,6,9" },
  { label: "1,4,7", pattern: "1,4,7" },
  { label: "2,5,8", pattern: "2,5,8" },
  { label: "all 9s", pattern: "9" },
  { label: "1,5,9", pattern: "1,5,9" },
];

export default function DigitCascade() {
  const [base, setBase] = useState(9);
  const [seedType, setSeedType] = useState("custom");
  const [seedLength, setSeedLength] = useState(18);
  const [customPattern, setCustomPattern] = useState("1,9");
  const [maxRows, setMaxRows] = useState(50);
  const [cellSize, setCellSize] = useState(14);
  const [fixedWidth, setFixedWidth] = useState(true);
  const [showMod3, setShowMod3] = useState(false);
  const [altPadding, setAltPadding] = useState(true);
  const [showCanvas, setShowCanvas] = useState(true);
  const [showComparison, setShowComparison] = useState(false);
  const [showAttractor, setShowAttractor] = useState(false);
  const [readoutRows, setReadoutRows] = useState(30);

  const generateSeed = useCallback((type, b, len, pattern) => {
    switch (type) {
      case "sequential": return generateSequentialSeed(b, len);
      case "primes":     return generatePrimeSeed(b, len);
      case "fibonacci":  return generateFibSeed(b, len);
      case "random":     return generateRandomSeed(b, len);
      case "custom":     return parseAndRepeatSeed(pattern, b, len);
      default:           return generateSequentialSeed(b, len);
    }
  }, []);

  const seed = generateSeed(seedType, base, seedLength, customPattern);
  const specialDigits = getSpecialDigits(base);
  const rows = seed.length ? generateCA(seed, maxRows, base, fixedWidth) : [];
  const period = detectPeriod(rows);
  const globalDensity = computeGlobalDensity(rows, specialDigits);
  const colors = generateColors(base);

  const comparisonData = showComparison
    ? COMPARISON_BASES.map((b) => {
        const s = generateSeed(seedType, b, seedLength, customPattern);
        const sp = getSpecialDigits(b);
        const r = generateCA(s, maxRows, b, fixedWidth);
        return { base: b, density: computeGlobalDensity(r, sp), special: Array.from(sp).sort((a, z) => a - z) };
      })
    : [];

  const s = { // shared input style
    background: "#0a0a0f",
    border: "1px solid #333",
    color: "#fff",
    padding: "6px 10px",
    fontSize: 14,
    fontFamily: "inherit",
    borderRadius: 2,
  };

  return (
    <div
      style={{
        background: "#0a0a0f",
        minHeight: "100vh",
        color: "#e0e0e0",
        fontFamily: "'Courier New', monospace",
        padding: "24px",
        boxSizing: "border-box",
      }}
    >
      {/* ── Header ── */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 900, letterSpacing: "0.15em", color: "#fff", margin: 0, textTransform: "uppercase" }}>
          Digital Cascade
        </h1>
        <p style={{ margin: "4px 0 0", color: "#444", fontSize: 10, letterSpacing: "0.1em" }}>
          DR OPERATOR · DENSITY ANALYSIS · COSET COLORING · ALTERNATING PAD READOUT
        </p>
      </div>

      {/* ── Controls ── */}
      <div style={{ background: "#111118", border: "1px solid #222", padding: 16, borderRadius: 4, marginBottom: 16 }}>
        <SectionLabel>CONTROLS</SectionLabel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>

          {/* DR Base */}
          <div>
            <label style={{ display: "block", fontSize: 10, color: "#888", marginBottom: 4, letterSpacing: "0.1em" }}>
              DR OPERATOR BASE
            </label>
            <select value={base} onChange={(e) => setBase(Number(e.target.value))} style={s}>
              {AVAILABLE_BASES.map((b) => (
                <option key={b} value={b}>DR{b}</option>
              ))}
            </select>
          </div>

          {/* Seed type */}
          <div>
            <label style={{ display: "block", fontSize: 10, color: "#888", marginBottom: 4, letterSpacing: "0.1em" }}>
              SEED TYPE
            </label>
            <select value={seedType} onChange={(e) => setSeedType(e.target.value)} style={s}>
              <option value="custom">Custom Pattern</option>
              <option value="sequential">Sequential (1,2,3…)</option>
              <option value="primes">Primes</option>
              <option value="fibonacci">Fibonacci</option>
              <option value="random">Random</option>
            </select>
          </div>

          <NumInput label="SEED LENGTH" value={seedLength} onChange={setSeedLength} min={2} max={100} />
          <NumInput label="MAX ROWS" value={maxRows} onChange={setMaxRows} min={5} max={500} />

          {/* Custom pattern input */}
          {seedType === "custom" && (
            <div style={{ flex: "1 1 220px" }}>
              <label style={{ display: "block", fontSize: 10, color: "#888", marginBottom: 4, letterSpacing: "0.1em" }}>
                PATTERN (repeats to seed length)
              </label>
              <input
                value={customPattern}
                onChange={(e) => setCustomPattern(e.target.value)}
                placeholder="1,9  or  1 9  or  19"
                style={{ ...s, width: "100%", boxSizing: "border-box" }}
              />
            </div>
          )}
        </div>

        {/* Presets */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12, alignItems: "center" }}>
          <span style={{ fontSize: 9, color: "#444", marginRight: 4, letterSpacing: "0.08em" }}>PRESETS:</span>
          {PRESETS.map((p) => {
            const active = customPattern === p.pattern && seedType === "custom";
            return (
              <button
                key={p.label}
                onClick={() => { setSeedType("custom"); setCustomPattern(p.pattern); }}
                style={{
                  background: active ? "#ff3366" : "#111118",
                  border: `1px solid ${active ? "#ff3366" : "#2a2a2a"}`,
                  color: active ? "#000" : "#666",
                  padding: "3px 9px",
                  fontSize: 9,
                  fontFamily: "inherit",
                  cursor: "pointer",
                  borderRadius: 2,
                  letterSpacing: "0.06em",
                  fontWeight: active ? 900 : 400,
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── View toggles ── */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <Toggle label="FIXED WIDTH (NULL BOUNDARY)" active={fixedWidth} onToggle={() => setFixedWidth(!fixedWidth)} />
        <Toggle label="MOD-3 COSET COLORS" active={showMod3} onToggle={() => setShowMod3(!showMod3)} accent="#ffaa00" />
        <Toggle label="ALT-ROW 9-PAD READOUT" active={altPadding} onToggle={() => setAltPadding(!altPadding)} accent="#00cc88" />
        <Toggle label="CANVAS VIEW" active={showCanvas} onToggle={() => setShowCanvas(!showCanvas)} />
        <Toggle label="COMPARE BASES"     active={showComparison} onToggle={() => setShowComparison(!showComparison)} />
        <Toggle label="ATTRACTOR ANALYSIS" active={showAttractor} onToggle={() => setShowAttractor(!showAttractor)} accent="#cc44ff" />
      </div>

      {/* ── Stats panel ── */}
      <div style={{ background: "#111118", border: "1px solid #222", padding: 16, borderRadius: 4, marginBottom: 16 }}>
        <SectionLabel>DR{base} ANALYSIS · {fixedWidth ? "FIXED WIDTH" : "TRIANGLE COLLAPSE"}</SectionLabel>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <Stat label="GLOBAL DENSITY" value={globalDensity.toFixed(4)} color="#ffcc00" />
          <Stat label="3 / BASE" value={(3 / base).toFixed(4)} color="#666" />
          <Stat
            label="DELTA"
            value={(globalDensity - 3 / base >= 0 ? "+" : "") + (globalDensity - 3 / base).toFixed(4)}
            color={Math.abs(globalDensity - 3 / base) < 0.02 ? "#00ff88" : "#ff6666"}
          />
          <Stat label="ROWS" value={`${rows.length}${period ? ` ⟳${period}` : ""}`} color="#fff" />
          <Stat
            label="SPECIAL DIGITS"
            value={Array.from(specialDigits).sort((a, b) => a - b).join(", ")}
            color="#aaa"
          />
        </div>
      </div>

      {/* ── Mod-3 legend ── */}
      {showMod3 && (
        <div style={{ display: "flex", gap: 20, marginBottom: 12, flexWrap: "wrap" }}>
          {MOD3_LABELS.map((label, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10 }}>
              <div style={{ width: 14, height: 14, background: MOD3_COLORS[i], borderRadius: 2 }} />
              <span style={{ color: "#666" }}>{label}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Per-digit color legend ── */}
      {!showMod3 && (
        <div style={{ display: "flex", gap: 3, flexWrap: "wrap", marginBottom: 12 }}>
          {Array.from({ length: base }, (_, i) => i + 1).map((d) => (
            <div key={d} style={{ display: "flex", alignItems: "center", gap: 2 }}>
              <div
                style={{
                  width: 10,
                  height: 10,
                  background: colors[d],
                  border: specialDigits.has(d) ? "2px solid #fff" : "1px solid #333",
                  borderRadius: 1,
                }}
              />
              <span style={{ fontSize: 8, color: specialDigits.has(d) ? "#ddd" : "#444" }}>{d}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Seed display ── */}
      <div style={{ fontSize: 10, color: "#555", marginBottom: 12, wordBreak: "break-all", letterSpacing: "0.04em" }}>
        SEED ({seed.length}): [{seed.slice(0, 60).join(", ")}{seed.length > 60 ? ", …" : ""}]
      </div>

      {/* ── Text Readout ── */}
      <div style={{ background: "#111118", border: "1px solid #222", padding: 16, borderRadius: 4, marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 8, flexWrap: "wrap" }}>
          <SectionLabel>
            {altPadding
              ? `TEXT READOUT · ALT ROWS PADDED WITH ${base}`
              : "TEXT READOUT"}
          </SectionLabel>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span style={{ fontSize: 10, color: "#555" }}>SHOW ROWS:</span>
            <input
              type="range"
              min={5}
              max={Math.min(rows.length, 200)}
              value={readoutRows}
              onChange={(e) => setReadoutRows(Number(e.target.value))}
              style={{ width: 80 }}
            />
            <span style={{ fontSize: 10, color: "#888" }}>{readoutRows}</span>
          </div>
        </div>
        {rows.length > 0 ? (
          <TextReadout
            rows={rows}
            base={base}
            showMod3={showMod3}
            colors={colors}
            specialDigits={specialDigits}
            altPadding={altPadding}
            maxDisplay={readoutRows}
          />
        ) : (
          <div style={{ color: "#555", padding: "24px", textAlign: "center", fontSize: 11 }}>
            Enter a valid seed pattern
          </div>
        )}
      </div>

      {/* ── Canvas ── */}
      {showCanvas && (
        <div style={{ background: "#111118", border: "1px solid #222", padding: 16, borderRadius: 4, marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 8, flexWrap: "wrap" }}>
            <SectionLabel>CANVAS VIEW</SectionLabel>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 10, color: "#555" }}>CELL: {cellSize}px</span>
              <input
                type="range"
                min={3}
                max={24}
                value={cellSize}
                onChange={(e) => setCellSize(Number(e.target.value))}
                style={{ width: 80 }}
              />
            </div>
          </div>
          <div style={{ overflowX: "auto", background: "#050508", padding: 6, borderRadius: 2 }}>
            <CascadeCanvas
              rows={rows}
              cellSize={cellSize}
              colors={colors}
              specialDigits={specialDigits}
              showMod3={showMod3}
              base={base}
            />
          </div>
        </div>
      )}

      {/* ── Density evolution ── */}
      <div style={{ background: "#111118", border: "1px solid #222", padding: 16, borderRadius: 4, marginBottom: 16 }}>
        <SectionLabel>DENSITY BY ROW</SectionLabel>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 1, height: 60 }}>
          {rows.slice(0, 150).map((row, i) => {
            const d = densitySpecial(row, specialDigits);
            return (
              <div
                key={i}
                title={`Row ${i}: ${(d * 100).toFixed(1)}%`}
                style={{
                  flex: 1,
                  height: `${d * 100}%`,
                  background: d > 0.4 ? "#ffcc00" : d > 0.3 ? "#5599ff" : "#2a2a3a",
                  minWidth: 1,
                  transition: "height 0.15s",
                }}
              />
            );
          })}
        </div>
        <div style={{ fontSize: 8, color: "#333", marginTop: 4 }}>
          Row 0 → {Math.min(rows.length - 1, 149)}
        </div>
      </div>

      {/* ── Attractor Analysis ── */}
      {showAttractor && <AttractorAnalysisPanel base={base} />}

      {/* ── Cross-base comparison ── */}
      {showComparison && (
        <div style={{ background: "#111118", border: "1px solid #222", padding: 16, borderRadius: 4, marginBottom: 16 }}>
          <SectionLabel>CROSS-BASE COMPARISON</SectionLabel>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #2a2a2a" }}>
                {["BASE", "SPECIAL", "DENSITY", "3/BASE", "Δ"].map((h) => (
                  <th key={h} style={{ padding: "6px 8px", textAlign: h === "BASE" || h === "SPECIAL" ? "left" : "right", color: "#555", fontWeight: 400 }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparisonData.map((d) => {
                const theoretical = 3 / d.base;
                const delta = d.density - theoretical;
                const isActive = d.base === base;
                return (
                  <tr key={d.base} style={{ borderBottom: "1px solid #151515" }}>
                    <td style={{ padding: "6px 8px", fontWeight: isActive ? 900 : 400, color: isActive ? "#ffcc00" : "#fff" }}>
                      DR{d.base}
                    </td>
                    <td style={{ padding: "6px 8px", color: "#555", fontSize: 10 }}>{d.special.join(",")}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right", color: "#fff", fontWeight: 700 }}>{d.density.toFixed(4)}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right", color: "#555" }}>{theoretical.toFixed(4)}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right", color: Math.abs(delta) < 0.02 ? "#00ff88" : Math.abs(delta) < 0.05 ? "#ffcc00" : "#ff6666" }}>
                      {delta >= 0 ? "+" : ""}{delta.toFixed(4)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Footer ── */}
      <div style={{ marginTop: 12, fontSize: 9, color: "#2a2a2a", letterSpacing: "0.08em", lineHeight: 1.8 }}>
        DR_b(n) = n mod b, with b→b · null boundary pads with base · cosets: 147 | 258 | 369
      </div>
    </div>
  );
}

// ── Stat block ────────────────────────────────────────────────────────────────

function Stat({ label, value, color }) {
  return (
    <div>
      <div style={{ fontSize: 9, color: "#444", letterSpacing: "0.06em" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 900, color, letterSpacing: "0.02em" }}>{value}</div>
    </div>
  );
}
