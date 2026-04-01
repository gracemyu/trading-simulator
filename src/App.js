import React, { useState, useEffect, useCallback, useRef } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area, BarChart, Bar, ScatterChart, Scatter, ComposedChart } from "recharts";
 
const COLORS = {
  bg: "#0a0e17",
  panel: "#111827",
  panelBorder: "#1e293b",
  accent: "#22d3ee",
  accentDim: "rgba(34,211,238,0.15)",
  green: "#34d399",
  red: "#f87171",
  orange: "#fb923c",
  purple: "#a78bfa",
  yellow: "#fbbf24",
  textPrimary: "#f1f5f9",
  textSecondary: "#94a3b8",
  textDim: "#64748b",
  gridLine: "rgba(148,163,184,0.08)",
};
 
function generateMarketData(steps = 200, noise = 0.5, latency = 3) {
  const data = [];
  let truePrice = 100;
  let noisyPrice = 100;
  let maPrice = 100;
  let kalmanEstimate = 100;
  let kalmanError = 1;
  const maWindow = [];
  const Q = noise * 0.5;
  const R = noise * 2;
 
  for (let i = 0; i < steps; i++) {
    const drift = 0.02 * Math.sin(i * 0.03) + 0.01 * Math.cos(i * 0.07);
    const shock = (Math.random() - 0.5) * 1.5;
    truePrice = truePrice * (1 + drift * 0.01 + shock * 0.01);
 
    const noiseComponent = (Math.random() - 0.5) * noise * 2;
    noisyPrice = truePrice + noiseComponent;
 
    const delayedIdx = Math.max(0, i - latency);
    const delayedPrice = i >= latency ? data[delayedIdx].truePrice : truePrice;
 
    maWindow.push(noisyPrice);
    if (maWindow.length > 10) maWindow.shift();
    maPrice = maWindow.reduce((a, b) => a + b, 0) / maWindow.length;
 
    const kalmanGain = kalmanError / (kalmanError + R);
    kalmanEstimate = kalmanEstimate + kalmanGain * (noisyPrice - kalmanEstimate);
    kalmanError = (1 - kalmanGain) * kalmanError + Q;
 
    const maError = Math.abs(maPrice - truePrice);
    const kalmanErrorVal = Math.abs(kalmanEstimate - truePrice);
    const latencyError = Math.abs(delayedPrice - truePrice);
 
    data.push({
      step: i,
      time: `${Math.floor(i / 60)}:${String(i % 60).padStart(2, "0")}`,
      truePrice: +truePrice.toFixed(3),
      noisyPrice: +noisyPrice.toFixed(3),
      maPrice: +maPrice.toFixed(3),
      kalmanEstimate: +kalmanEstimate.toFixed(3),
      delayedPrice: +delayedPrice.toFixed(3),
      maError: +maError.toFixed(4),
      kalmanError: +kalmanErrorVal.toFixed(4),
      latencyError: +latencyError.toFixed(4),
      noise: +noiseComponent.toFixed(4),
    });
  }
  return data;
}
 
function computeMetrics(data) {
  const n = data.length;
  const maRMSE = Math.sqrt(data.reduce((s, d) => s + d.maError ** 2, 0) / n);
  const kalmanRMSE = Math.sqrt(data.reduce((s, d) => s + d.kalmanError ** 2, 0) / n);
  const latencyRMSE = Math.sqrt(data.reduce((s, d) => s + d.latencyError ** 2, 0) / n);
  const avgNoise = data.reduce((s, d) => s + Math.abs(d.noise), 0) / n;
  const maxDrawdown = data.reduce((max, d) => Math.max(max, d.maError), 0);
  const kalmanImprovement = ((maRMSE - kalmanRMSE) / maRMSE * 100);
  return { maRMSE, kalmanRMSE, latencyRMSE, avgNoise, maxDrawdown, kalmanImprovement };
}
 
const MetricCard = ({ label, value, unit, color, sub }) => (
  <div style={{
    background: `linear-gradient(135deg, ${COLORS.panel}, ${COLORS.bg})`,
    border: `1px solid ${COLORS.panelBorder}`,
    borderRadius: 12,
    padding: "16px 18px",
    flex: "1 1 140px",
    minWidth: 140,
    position: "relative",
    overflow: "hidden",
  }}>
    <div style={{
      position: "absolute", top: 0, left: 0, right: 0, height: 2,
      background: color || COLORS.accent, opacity: 0.7,
    }} />
    <div style={{ fontSize: 11, color: COLORS.textDim, textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 6, fontFamily: "'JetBrains Mono', monospace" }}>
      {label}
    </div>
    <div style={{ fontSize: 22, fontWeight: 700, color: color || COLORS.textPrimary, fontFamily: "'JetBrains Mono', monospace" }}>
      {value}<span style={{ fontSize: 12, color: COLORS.textDim, marginLeft: 3 }}>{unit}</span>
    </div>
    {sub && <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 4 }}>{sub}</div>}
  </div>
);
 
const PanelHeader = ({ title, subtitle }) => (
  <div style={{ marginBottom: 14 }}>
    <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: COLORS.textPrimary, letterSpacing: 0.5, fontFamily: "'Space Grotesk', sans-serif" }}>
      {title}
    </h3>
    {subtitle && <div style={{ fontSize: 11, color: COLORS.textDim, marginTop: 2 }}>{subtitle}</div>}
  </div>
);
 
const ChartPanel = ({ title, subtitle, children }) => (
  <div style={{
    background: COLORS.panel,
    border: `1px solid ${COLORS.panelBorder}`,
    borderRadius: 14,
    padding: "20px 18px 14px",
  }}>
    <PanelHeader title={title} subtitle={subtitle} />
    {children}
  </div>
);
 
const customTooltipStyle = {
  backgroundColor: COLORS.bg,
  border: `1px solid ${COLORS.panelBorder}`,
  borderRadius: 8,
  padding: "10px 14px",
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 11,
};
 
export default function App() {
  const [noiseLevel, setNoiseLevel] = useState(1.0);
  const [latency, setLatency] = useState(5);
  const [simSteps, setSimSteps] = useState(200);
  const [data, setData] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [activeView, setActiveView] = useState("signals");
  const [fontsLoaded, setFontsLoaded] = useState(false);
 
  useEffect(() => {
    const link = document.createElement("link");
    link.href = "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Space+Grotesk:wght@400;500;600;700&display=swap";
    link.rel = "stylesheet";
    document.head.appendChild(link);
    link.onload = () => setFontsLoaded(true);
  }, []);
 
  const runSimulation = useCallback(() => {
    setIsRunning(true);
    setTimeout(() => {
      const newData = generateMarketData(simSteps, noiseLevel, latency);
      setData(newData);
      setMetrics(computeMetrics(newData));
      setIsRunning(false);
    }, 300);
  }, [noiseLevel, latency, simSteps]);
 
  useEffect(() => { runSimulation(); }, []);
 
  const views = ["signals", "errors", "noise"];
 
  return (
    <div style={{
      minHeight: "100vh",
      background: COLORS.bg,
      color: COLORS.textPrimary,
      fontFamily: "'Space Grotesk', sans-serif",
      padding: "24px 20px 40px",
    }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Space+Grotesk:wght@400;500;600;700&display=swap" />
 
      {/* Header */}
      <div style={{ maxWidth: 1100, margin: "0 auto 28px" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 14, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 11, color: COLORS.accent, textTransform: "uppercase", letterSpacing: 2.5, marginBottom: 4, fontFamily: "'JetBrains Mono', monospace" }}>
              ECE 1100 Discovery Project
            </div>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: -0.5, lineHeight: 1.2 }}>
              State Estimation & Latency
              <span style={{ color: COLORS.textDim, fontWeight: 400 }}> in Simulated Trading Systems</span>
            </h1>
          </div>
        </div>
        <p style={{ color: COLORS.textSecondary, fontSize: 13, marginTop: 10, maxWidth: 680, lineHeight: 1.6 }}>
          Interactive simulator analyzing how noise and latency affect signal estimation. 
          Compare Moving Average and Kalman Filter performance under varying stochastic conditions.
        </p>
      </div>
 
      {/* Controls */}
      <div style={{ maxWidth: 1100, margin: "0 auto 22px" }}>
        <div style={{
          background: COLORS.panel,
          border: `1px solid ${COLORS.panelBorder}`,
          borderRadius: 14,
          padding: "18px 22px",
          display: "flex",
          gap: 28,
          alignItems: "flex-end",
          flexWrap: "wrap",
        }}>
          <div style={{ flex: "1 1 180px" }}>
            <label style={{ fontSize: 11, color: COLORS.textDim, textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 8, fontFamily: "'JetBrains Mono', monospace" }}>
              Noise Level <span style={{ color: COLORS.orange }}>{noiseLevel.toFixed(1)}σ</span>
            </label>
            <input type="range" min="0.1" max="3" step="0.1" value={noiseLevel}
              onChange={e => setNoiseLevel(+e.target.value)}
              style={{ width: "100%", accentColor: COLORS.orange }}
            />
          </div>
          <div style={{ flex: "1 1 180px" }}>
            <label style={{ fontSize: 11, color: COLORS.textDim, textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 8, fontFamily: "'JetBrains Mono', monospace" }}>
              Latency <span style={{ color: COLORS.purple }}>{latency} steps</span>
            </label>
            <input type="range" min="0" max="20" step="1" value={latency}
              onChange={e => setLatency(+e.target.value)}
              style={{ width: "100%", accentColor: COLORS.purple }}
            />
          </div>
          <div style={{ flex: "1 1 140px" }}>
            <label style={{ fontSize: 11, color: COLORS.textDim, textTransform: "uppercase", letterSpacing: 1, display: "block", marginBottom: 8, fontFamily: "'JetBrains Mono', monospace" }}>
              Sim Steps <span style={{ color: COLORS.accent }}>{simSteps}</span>
            </label>
            <input type="range" min="50" max="500" step="10" value={simSteps}
              onChange={e => setSimSteps(+e.target.value)}
              style={{ width: "100%", accentColor: COLORS.accent }}
            />
          </div>
          <button onClick={runSimulation} disabled={isRunning}
            style={{
              background: isRunning ? COLORS.panelBorder : `linear-gradient(135deg, ${COLORS.accent}, #06b6d4)`,
              color: isRunning ? COLORS.textDim : COLORS.bg,
              border: "none",
              borderRadius: 10,
              padding: "12px 28px",
              fontSize: 13,
              fontWeight: 700,
              cursor: isRunning ? "wait" : "pointer",
              fontFamily: "'JetBrains Mono', monospace",
              letterSpacing: 0.5,
              transition: "all 0.2s",
              whiteSpace: "nowrap",
            }}>
            {isRunning ? "RUNNING..." : "▶ RUN SIM"}
          </button>
        </div>
      </div>
 
      {/* Metrics */}
      {metrics && (
        <div style={{ maxWidth: 1100, margin: "0 auto 22px", display: "flex", gap: 12, flexWrap: "wrap" }}>
          <MetricCard label="Kalman RMSE" value={metrics.kalmanRMSE.toFixed(3)} color={COLORS.accent} sub="Root mean square error" />
          <MetricCard label="MA RMSE" value={metrics.maRMSE.toFixed(3)} color={COLORS.orange} sub="Moving avg error" />
          <MetricCard label="Latency RMSE" value={metrics.latencyRMSE.toFixed(3)} color={COLORS.purple} sub="Delay-induced error" />
          <MetricCard label="Kalman Advantage" value={`${metrics.kalmanImprovement.toFixed(1)}`} unit="%" color={metrics.kalmanImprovement > 0 ? COLORS.green : COLORS.red} sub={metrics.kalmanImprovement > 0 ? "Better than MA" : "Worse than MA"} />
          <MetricCard label="Avg Noise" value={metrics.avgNoise.toFixed(3)} color={COLORS.yellow} sub="Mean absolute noise" />
        </div>
      )}
 
      {/* View Tabs */}
      <div style={{ maxWidth: 1100, margin: "0 auto 16px", display: "flex", gap: 6 }}>
        {views.map(v => (
          <button key={v} onClick={() => setActiveView(v)}
            style={{
              background: activeView === v ? COLORS.accentDim : "transparent",
              border: `1px solid ${activeView === v ? COLORS.accent : COLORS.panelBorder}`,
              color: activeView === v ? COLORS.accent : COLORS.textDim,
              borderRadius: 8,
              padding: "8px 18px",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "'JetBrains Mono', monospace",
              textTransform: "uppercase",
              letterSpacing: 1,
              transition: "all 0.2s",
            }}>
            {v === "signals" ? "Price Signals" : v === "errors" ? "Error Analysis" : "Noise Distribution"}
          </button>
        ))}
      </div>
 
      {/* Charts */}
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        {activeView === "signals" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <ChartPanel title="Price Signal Comparison" subtitle="True price vs. noisy observations and filter estimates">
              <ResponsiveContainer width="100%" height={360}>
                <ComposedChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.gridLine} />
                  <XAxis dataKey="step" tick={{ fontSize: 10, fill: COLORS.textDim }} interval={Math.floor(data.length / 8)} />
                  <YAxis tick={{ fontSize: 10, fill: COLORS.textDim }} domain={["auto", "auto"]} />
                  <Tooltip contentStyle={customTooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }} />
                  <Area type="monotone" dataKey="noisyPrice" fill={COLORS.accentDim} stroke="transparent" name="Noisy Signal" />
                  <Line type="monotone" dataKey="truePrice" stroke={COLORS.textPrimary} strokeWidth={2} dot={false} name="True Price" />
                  <Line type="monotone" dataKey="kalmanEstimate" stroke={COLORS.accent} strokeWidth={2} dot={false} name="Kalman Filter" />
                  <Line type="monotone" dataKey="maPrice" stroke={COLORS.orange} strokeWidth={1.5} dot={false} strokeDasharray="4 3" name="Moving Average" />
                  <Line type="monotone" dataKey="delayedPrice" stroke={COLORS.purple} strokeWidth={1.5} dot={false} strokeDasharray="2 4" name="Delayed Signal" />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartPanel>
          </div>
        )}
 
        {activeView === "errors" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <ChartPanel title="Estimation Error Over Time" subtitle="Absolute error of each estimation method compared to true price">
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.gridLine} />
                  <XAxis dataKey="step" tick={{ fontSize: 10, fill: COLORS.textDim }} interval={Math.floor(data.length / 8)} />
                  <YAxis tick={{ fontSize: 10, fill: COLORS.textDim }} />
                  <Tooltip contentStyle={customTooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }} />
                  <Area type="monotone" dataKey="latencyError" fill="rgba(167,139,250,0.15)" stroke={COLORS.purple} strokeWidth={1.5} name="Latency Error" />
                  <Area type="monotone" dataKey="maError" fill="rgba(251,146,60,0.12)" stroke={COLORS.orange} strokeWidth={1.5} name="MA Error" />
                  <Area type="monotone" dataKey="kalmanError" fill="rgba(34,211,238,0.12)" stroke={COLORS.accent} strokeWidth={1.5} name="Kalman Error" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title="Error Comparison Bars" subtitle="Sampled error at every 10th step">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.filter((_, i) => i % 10 === 0)} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.gridLine} />
                  <XAxis dataKey="step" tick={{ fontSize: 10, fill: COLORS.textDim }} />
                  <YAxis tick={{ fontSize: 10, fill: COLORS.textDim }} />
                  <Tooltip contentStyle={customTooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }} />
                  <Bar dataKey="kalmanError" fill={COLORS.accent} name="Kalman" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="maError" fill={COLORS.orange} name="Moving Avg" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="latencyError" fill={COLORS.purple} name="Latency" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>
          </div>
        )}
 
        {activeView === "noise" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <ChartPanel title="Noise Component Over Time" subtitle="Raw noise added to the true price signal at each step">
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.gridLine} />
                  <XAxis dataKey="step" tick={{ fontSize: 10, fill: COLORS.textDim }} interval={Math.floor(data.length / 8)} />
                  <YAxis tick={{ fontSize: 10, fill: COLORS.textDim }} />
                  <Tooltip contentStyle={customTooltipStyle} />
                  <Area type="monotone" dataKey="noise" fill="rgba(251,191,36,0.15)" stroke={COLORS.yellow} strokeWidth={1.5} name="Noise" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartPanel>
            <ChartPanel title="Signal-to-Noise Visualization" subtitle="True price overlaid with noisy observations">
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.gridLine} />
                  <XAxis dataKey="step" tick={{ fontSize: 10, fill: COLORS.textDim }} interval={Math.floor(data.length / 8)} />
                  <YAxis tick={{ fontSize: 10, fill: COLORS.textDim }} domain={["auto", "auto"]} />
                  <Tooltip contentStyle={customTooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }} />
                  <Scatter dataKey="noisyPrice" fill={COLORS.yellow} opacity={0.3} name="Noisy Obs" r={1.5} data={data} />
                  <Line type="monotone" dataKey="truePrice" stroke={COLORS.textPrimary} strokeWidth={2} dot={false} name="True Price" />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartPanel>
          </div>
        )}
      </div>
 
 
    </div>
  );
}
