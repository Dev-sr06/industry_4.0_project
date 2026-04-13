import { useState, useEffect, useRef, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

const SOCKET_URL = "http://localhost:5000";
const MAX_POINTS = 60;
const SCENARIOS = {
  NEW: "NEW / GOOD TOOL",
  WORN: "WORN TOOL",
  CRITICAL: "CRITICAL — REPLACE",
};

function classifyWear(current, vibration, temp) {
  const score =
    (Math.min(current / 3.5, 1) * 0.35 +
      Math.min(vibration / 0.8, 1) * 0.40 +
      Math.min((temp - 35) / 45, 1) * 0.25) *
    100;
  return Math.max(0, Math.min(100, score));
}

function getMLState(wear) {
  if (wear < 40) return { label: "GOOD — NOMINAL", color: "#00e676", bg: "#0a2e1a" };
  if (wear < 70) return { label: "WARN — MONITOR", color: "#ffb300", bg: "#2a1e00" };
  return { label: "CRITICAL — REPLACE", color: "#f44336", bg: "#2a0a0a" };
}

function getConfidence(wear) {
  if (wear < 40) return 94 + Math.round(Math.random() * 4);
  if (wear < 70) return 82 + Math.round(Math.random() * 8);
  return 88 + Math.round(Math.random() * 6);
}

function getPrediction(wear, scenario) {
  if (scenario === SCENARIOS.CRITICAL || wear >= 70) {
    return {
      predictive: "Tool operating outside safe parameters. Immediate replacement recommended. Risk of catastrophic failure is elevated.",
      prescriptive: "Stop operation immediately. Replace tool before resuming. Inspect spindle bearings for damage.",
      forecast: `Wear rate: ~1.8%/min. Replacement OVERDUE. Continued use risks spindle damage.`,
    };
  }
  if (scenario === SCENARIOS.WORN || wear >= 40) {
    return {
      predictive: `Tool showing progressive wear. Estimated remaining useful life: ~${Math.round((70 - wear) / 0.5)} min at current load.`,
      prescriptive: "Schedule replacement within 2 hours. Reduce feed rate by 15%. Monitor vibration closely.",
      forecast: `Wear rate: ~0.5%/min. Projected replacement in ~${Math.round((70 - wear) / 0.5)} minutes of operation.`,
    };
  }
  return {
    predictive: `Tool operating within nominal parameters. Estimated remaining useful life: ~${Math.round((70 - wear) / 0.15)} hrs at current load.`,
    prescriptive: "Continue current operation. Schedule next inspection in 8 hours. Maintain spindle speed below 4500 RPM.",
    forecast: `Wear rate: 0.15%/min. Projected replacement in ~${Math.round((70 - wear) / 0.15)} hours of operation.`,
  };
}

function WearGauge({ wear, mlLabel, color }) {
  const radius = 70;
  const stroke = 10;
  const cx = 90, cy = 90;
  const startAngle = -220;
  const endAngle = 40;
  const totalDeg = endAngle - startAngle;
  const fillDeg = (wear / 100) * totalDeg;

  function polarToCartesian(cx, cy, r, angle) {
    const rad = ((angle - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arc(cx, cy, r, startAngle, endAngle) {
    const s = polarToCartesian(cx, cy, r, startAngle);
    const e = polarToCartesian(cx, cy, r, endAngle);
    const large = endAngle - startAngle <= 180 ? 0 : 1;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
  }

  return (
    <svg width="180" height="160" viewBox="0 0 180 160">
      <path
        d={arc(cx, cy, radius, startAngle, endAngle)}
        fill="none"
        stroke="#1a2a3a"
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      {wear > 0 && (
        <path
          d={arc(cx, cy, radius, startAngle, startAngle + fillDeg)}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
        />
      )}
      <text x={cx} y={cy + 5} textAnchor="middle" fontSize="28" fontWeight="700" fill={color}>
        {Math.round(wear)}%
      </text>
      <text x={cx} y={cy + 22} textAnchor="middle" fontSize="9" fill="#607080" letterSpacing="1">
        WEAR LEVEL
      </text>
    </svg>
  );
}

function MetricCard({ label, value, unit, color, mini }) {
  return (
    <div style={{
      background: "#0d1f2d",
      border: "1px solid #1a3045",
      borderRadius: 10,
      padding: "12px 16px",
      minWidth: 0,
    }}>
      <div style={{ fontSize: 10, color: "#4a7090", letterSpacing: 1, marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: mini ? 22 : 30, fontWeight: 700, color, lineHeight: 1 }}>
        {value}<span style={{ fontSize: 14, color, marginLeft: 4 }}>{unit}</span>
      </div>
      {mini && <div style={{ marginTop: 8, height: 2, background: color, borderRadius: 2, opacity: 0.5 }} />}
    </div>
  );
}

function MiniSparkline({ data, color }) {
  if (!data || data.length < 2) return <div style={{ height: 40 }} />;
  const vals = data.map(d => d.v);
  const min = Math.min(...vals), max = Math.max(...vals);
  const range = max - min || 1;
  const W = 100, H = 40;
  const pts = vals.map((v, i) => {
    const x = (i / (vals.length - 1)) * W;
    const y = H - ((v - min) / range) * (H - 4) - 2;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function StatusBadge({ label, color, bg }) {
  return (
    <div style={{
      background: bg,
      border: `1px solid ${color}40`,
      borderRadius: 8,
      padding: "8px 20px",
      display: "flex",
      alignItems: "center",
      gap: 10,
    }}>
      <div style={{ width: 10, height: 10, borderRadius: "50%", background: color, boxShadow: `0 0 8px ${color}` }} />
      <span style={{ color, fontWeight: 700, fontSize: 14, letterSpacing: 0.5 }}>{label}</span>
    </div>
  );
}

export default function App() {
  const [sensorHistory, setSensorHistory] = useState([]);
  const [currentData, setCurrentData] = useState({ current: 1.0, vibration: 0.12, temp: 41.2 });
  const [scenario, setScenario] = useState(SCENARIOS.NEW);
  const [sessionStats, setSessionStats] = useState({ samples: 0, good: 0, warn: 0, critical: 0, alerts: 0 });
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);
  const tickRef = useRef(null);

  const processData = useCallback((raw) => {
    const current = parseFloat(raw.current ?? raw.motorCurrent ?? raw.I ?? 1.0);
    const vibration = parseFloat(raw.vibration ?? raw.vibrationRms ?? raw.vib ?? 0.12);
    const temp = parseFloat(raw.temperature ?? raw.motorTemp ?? raw.temp ?? 41.2);
    const ts = Date.now();
    setCurrentData({ current, vibration, temp });
    setSensorHistory(prev => {
      const next = [...prev, { ts, t: new Date(ts).toLocaleTimeString(), current, vibration, temp }];
      return next.length > MAX_POINTS ? next.slice(-MAX_POINTS) : next;
    });
    setSessionStats(prev => {
      const wear = classifyWear(current, vibration, temp);
      const state = getMLState(wear);
      const isGood = state.label.includes("GOOD");
      const isWarn = state.label.includes("WARN");
      const isCrit = state.label.includes("CRITICAL");
      return {
        samples: prev.samples + 1,
        good: prev.good + (isGood ? 1 : 0),
        warn: prev.warn + (isWarn ? 1 : 0),
        critical: prev.critical + (isCrit ? 1 : 0),
        alerts: prev.alerts + (isCrit ? 1 : 0),
      };
    });
  }, []);

  useEffect(() => {
    const tryConnect = () => {
      try {
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/socket.io/4.7.2/socket.io.min.js";
        script.onload = () => {
          const socket = window.io(SOCKET_URL, { transports: ["websocket", "polling"] });
          socketRef.current = socket;
          socket.on("connect", () => setConnected(true));
          socket.on("disconnect", () => setConnected(false));
          socket.on("sensorData", processData);
        };
        document.head.appendChild(script);
      } catch (e) {}
    };
    tryConnect();
    return () => socketRef.current?.disconnect();
  }, [processData]);

  useEffect(() => {
    const baseValues = {
      [SCENARIOS.NEW]: { current: [0.9, 1.2], vibration: [0.10, 0.15], temp: [40, 44] },
      [SCENARIOS.WORN]: { current: [1.8, 2.5], vibration: [0.35, 0.55], temp: [58, 68] },
      [SCENARIOS.CRITICAL]: { current: [2.8, 3.8], vibration: [0.65, 0.90], temp: [72, 88] },
    };
    if (!connected) {
      tickRef.current = setInterval(() => {
        const b = baseValues[scenario];
        const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
        const noise = (v, p) => v * (1 + (Math.random() - 0.5) * p);
        processData({
          current: noise(rnd(...b.current), 0.06),
          vibration: noise(rnd(...b.vibration), 0.08),
          temp: noise(rnd(...b.temp), 0.03),
        });
      }, 600);
    }
    return () => clearInterval(tickRef.current);
  }, [connected, scenario, processData]);

  const wear = classifyWear(currentData.current, currentData.vibration, currentData.temp);
  const mlState = getMLState(wear);
  const confidence = getConfidence(wear);
  const prediction = getPrediction(wear, scenario);
  const now = new Date().toLocaleTimeString();

  const sparkCurrent = sensorHistory.map(d => ({ v: d.current }));
  const sparkVib = sensorHistory.map(d => ({ v: d.vibration }));
  const sparkTemp = sensorHistory.map(d => ({ v: d.temp }));

  return (
    <div style={{
      background: "#060f1a",
      minHeight: "100vh",
      color: "#c8dae8",
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      fontSize: 13,
      padding: 0,
    }}>
      {/* Header */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "14px 24px",
        borderBottom: "1px solid #0e2030",
        background: "#080f1c",
      }}>
        <div>
          <div style={{ color: "#00bcd4", fontWeight: 700, fontSize: 11, letterSpacing: 3 }}>NEXUS</div>
          <div style={{ fontWeight: 700, fontSize: 16, color: "#e0f0ff", letterSpacing: 1 }}>TOOL CONDITION INTELLIGENCE</div>
        </div>
        <StatusBadge label={mlState.label} color={mlState.color} bg={mlState.bg} />
        <div style={{ textAlign: "right" }}>
          <div style={{ color: "#00bcd4", fontSize: 11, letterSpacing: 1 }}>
            WS: {connected ? "LIVE" : "SIMULATING"}
          </div>
          <div style={{ fontWeight: 700, fontSize: 18, color: "#e0f0ff" }}>{now}</div>
        </div>
      </div>

      <div style={{ padding: "16px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Metric Cards Row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
          <div style={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 10, padding: "12px 16px" }}>
            <div style={{ fontSize: 10, color: "#4a7090", letterSpacing: 1, marginBottom: 6 }}>MOTOR CURRENT</div>
            <div style={{ fontSize: 30, fontWeight: 700, color: "#00bcd4", lineHeight: 1 }}>
              {currentData.current.toFixed(2)}<span style={{ fontSize: 14, marginLeft: 4 }}>A</span>
            </div>
            <MiniSparkline data={sparkCurrent} color="#00bcd4" />
          </div>
          <div style={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 10, padding: "12px 16px" }}>
            <div style={{ fontSize: 10, color: "#4a7090", letterSpacing: 1, marginBottom: 6 }}>VIBRATION RMS</div>
            <div style={{ fontSize: 30, fontWeight: 700, color: "#ffc107", lineHeight: 1 }}>
              {currentData.vibration.toFixed(3)}<span style={{ fontSize: 14, marginLeft: 4 }}>g</span>
            </div>
            <MiniSparkline data={sparkVib} color="#ffc107" />
          </div>
          <div style={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 10, padding: "12px 16px" }}>
            <div style={{ fontSize: 10, color: "#4a7090", letterSpacing: 1, marginBottom: 6 }}>MOTOR TEMP</div>
            <div style={{ fontSize: 30, fontWeight: 700, color: "#ff7043", lineHeight: 1 }}>
              {currentData.temp.toFixed(1)}<span style={{ fontSize: 14, marginLeft: 4 }}>°C</span>
            </div>
            <MiniSparkline data={sparkTemp} color="#ff7043" />
          </div>
          <div style={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 10, padding: "12px 16px" }}>
            <div style={{ fontSize: 10, color: "#4a7090", letterSpacing: 1, marginBottom: 6 }}>ML CONFIDENCE</div>
            <div style={{ fontSize: 30, fontWeight: 700, color: "#e040fb", lineHeight: 1 }}>
              {confidence}<span style={{ fontSize: 14, marginLeft: 4 }}>%</span>
            </div>
            <div style={{ marginTop: 14, height: 3, background: "#e040fb", borderRadius: 2, width: `${confidence}%` }} />
          </div>
        </div>

        {/* Main Content */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: 16 }}>
          {/* Chart */}
          <div style={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 10, padding: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#00bcd4" }} />
              <span style={{ color: "#e0f0ff", fontWeight: 600, letterSpacing: 1 }}>SENSOR SIGNALS — REAL TIME</span>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={sensorHistory} margin={{ top: 4, right: 8, bottom: 4, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#0e2030" />
                <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#4a7090" }} interval={Math.floor(sensorHistory.length / 6)} />
                <YAxis tick={{ fontSize: 9, fill: "#4a7090" }} />
                <Tooltip
                  contentStyle={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 6, fontSize: 11 }}
                  labelStyle={{ color: "#4a7090" }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
                  formatter={(v) => <span style={{ color: "#c8dae8" }}>{v}</span>}
                />
                <Line type="monotone" dataKey="current" stroke="#00bcd4" dot={false} strokeWidth={1.5} name="Current (A)" />
                <Line type="monotone" dataKey="vibration" stroke="#ffc107" dot={false} strokeWidth={1.5} name="Vibration (g)" />
                <Line type="monotone" dataKey="temp" stroke="#ff7043" dot={false} strokeWidth={1.5} name="Temperature (°C)" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Wear Gauge */}
          <div style={{
            background: "#0d1f2d",
            border: "1px solid #1a3045",
            borderRadius: 10,
            padding: "16px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}>
            <div style={{ color: "#e0f0ff", fontWeight: 600, letterSpacing: 1, fontSize: 13 }}>WEAR GAUGE</div>
            <WearGauge wear={wear} color={mlState.color} />
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "#4a7090", letterSpacing: 1, marginBottom: 4 }}>ML PREDICTION</div>
              <div style={{
                color: mlState.color,
                fontWeight: 700,
                fontSize: 13,
                letterSpacing: 0.5,
                background: mlState.bg,
                padding: "4px 12px",
                borderRadius: 6,
                border: `1px solid ${mlState.color}40`,
              }}>
                {wear < 40 ? "NEW TOOL" : wear < 70 ? "WORN TOOL" : "REPLACE NOW"}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Row */}
        <div style={{ display: "grid", gridTemplateColumns: "220px 1fr 180px", gap: 16 }}>
          {/* Simulate Scenario */}
          <div style={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 10, padding: 16 }}>
            <div style={{ color: "#4a7090", fontSize: 10, letterSpacing: 1, marginBottom: 12 }}>SIMULATE SCENARIO</div>
            {[
              { key: SCENARIOS.NEW, color: "#00e676", icon: "✓", bg: "#0a2e1a" },
              { key: SCENARIOS.WORN, color: "#ffc107", icon: "⚠", bg: "#2a1e00" },
              { key: SCENARIOS.CRITICAL, color: "#f44336", icon: "✕", bg: "#2a0a0a" },
            ].map(({ key, color, icon, bg }) => (
              <button
                key={key}
                onClick={() => setScenario(key)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  width: "100%",
                  padding: "9px 12px",
                  marginBottom: 8,
                  borderRadius: 6,
                  border: scenario === key ? `1.5px solid ${color}` : "1px solid #1a3045",
                  background: scenario === key ? bg : "transparent",
                  color: scenario === key ? color : "#607080",
                  fontWeight: 700,
                  fontSize: 11,
                  letterSpacing: 0.5,
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.2s",
                }}
              >
                <span style={{ fontSize: 12 }}>{icon}</span>
                {key}
              </button>
            ))}
          </div>

          {/* ML Insights */}
          <div style={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 10, padding: 16 }}>
            <div style={{ color: "#e0f0ff", fontWeight: 600, fontSize: 12, letterSpacing: 1, marginBottom: 14 }}>
              ML INSIGHTS — PREDICTIVE & PRESCRIPTIVE MAINTENANCE
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {[
                { tag: "PREDICTIVE", text: prediction.predictive, color: "#00bcd4", border: "#00bcd4" },
                { tag: "PRESCRIPTIVE", text: prediction.prescriptive, color: "#00e676", border: "#00e676" },
                { tag: "ML FORECAST", text: prediction.forecast, color: "#7c4dff", border: "#7c4dff" },
              ].map(({ tag, text, color, border }) => (
                <div key={tag} style={{
                  borderLeft: `3px solid ${border}`,
                  paddingLeft: 12,
                  paddingBottom: 10,
                  borderBottom: "1px solid #0e2030",
                }}>
                  <div style={{ color, fontSize: 10, fontWeight: 700, letterSpacing: 1, marginBottom: 4 }}>
                    [{tag}]
                  </div>
                  <div style={{ color: "#c8dae8", lineHeight: 1.6, fontSize: 12 }}>{text}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Session Stats */}
          <div style={{ background: "#0d1f2d", border: "1px solid #1a3045", borderRadius: 10, padding: 16 }}>
            <div style={{ color: "#e0f0ff", fontWeight: 600, fontSize: 12, letterSpacing: 1, marginBottom: 14 }}>
              SESSION STATS
            </div>
            {[
              { label: "SAMPLES", val: sessionStats.samples, color: "#c8dae8" },
              { label: "GOOD", val: sessionStats.good, color: "#00e676" },
              { label: "WARN", val: sessionStats.warn, color: "#ffc107" },
              { label: "CRITICAL", val: sessionStats.critical, color: "#f44336" },
              { label: "ALERTS", val: sessionStats.alerts, color: "#e040fb" },
            ].map(({ label, val, color }) => (
              <div key={label} style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "6px 0",
                borderBottom: "1px solid #0e2030",
              }}>
                <span style={{ color: "#4a7090", fontSize: 10, letterSpacing: 1 }}>{label}</span>
                <span style={{ color, fontWeight: 700, fontSize: 15 }}>{val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}