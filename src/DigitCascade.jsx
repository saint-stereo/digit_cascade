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
        <Toggle label="COMPARE BASES" active={showComparison} onToggle={() => setShowComparison(!showComparison)} />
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
