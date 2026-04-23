// src/App.jsx
import { useState, useEffect, useRef } from "react";
import {
  BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell,
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ComposedChart, Line
} from "recharts";

const API = "http://localhost:3001/api";

const POLICY_TYPES   = ["Auto", "Home", "Life", "Health", "Commercial", "Travel"];
const CLAIM_STATUSES = ["Open", "Closed", "Pending", "Denied", "Under Review"];
const AGENTS         = ["Agent_A","Agent_B","Agent_C","Agent_D","Agent_E","Agent_F","Agent_G","Agent_H"];
const REGIONS        = ["Northeast","Southeast","Midwest","Southwest","West","Northwest"];
const RISK_LEVELS    = ["Low","Medium","High","Critical"];

// ── THEME ──────────────────────────────────────
const C = {
  bg: "#060910", card: "#0d1117", border: "#1c2333",
  text: "#cdd9e5", muted: "#6e7f95",
  a1: "#4f9eff", a2: "#39d353", a3: "#ff6b6b",
  a4: "#c79af7", a5: "#ffb347", a6: "#56cbf9",
};
const COLORS     = [C.a1, C.a2, C.a3, C.a4, C.a5, C.a6, "#ff9de2"];
const RISK_COLOR = { Low: C.a2, Medium: C.a5, High: C.a3, Critical: C.a4 };

const GRID = <CartesianGrid strokeDasharray="3 3" stroke={C.border} />;
const tooltipStyle = {
  contentStyle: { background: "#161b22", border: `1px solid ${C.border}`,
    borderRadius: 8, fontFamily: "'JetBrains Mono',monospace",
    fontSize: 12, color: C.text },
  cursor: { fill: "rgba(79,158,255,0.07)" },
};
const axisStyle = { fill: C.muted, fontSize: 11, fontFamily: "'JetBrains Mono',monospace" };
const fmt = n => n >= 1e6 ? `$${(n/1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n/1e3).toFixed(0)}K` : `$${n}`;

// ─────────────────────────────────────────────
// CHATBOT BRAIN — rule-based keyword parser
// ─────────────────────────────────────────────
const DEFAULT_FILTERS = {
  policyType: null, region: null, riskLevel: null,
  agent: null, claimStatus: null,
};

function parseMessage(msg, currentFilters) {
  const text    = msg.toLowerCase();
  const filters = { ...currentFilters };
  const replies = [];

  // ── RESET ──
  if (/\b(reset|clear|all|show all|remove filter|start over)\b/.test(text)) {
    return {
      filters: { ...DEFAULT_FILTERS },
      reply: "✅ All filters cleared! Showing the full dataset again.",
    };
  }

  // ── HELP ──
  if (/\b(help|what can|commands|options)\b/.test(text)) {
    return {
      filters,
      reply: `Here's what I can filter for you:\n\n📋 **Policy Type** — Auto, Home, Life, Health, Commercial, Travel\n🗺️ **Region** — Northeast, Southeast, Midwest, Southwest, West, Northwest\n⚠️ **Risk Level** — Low, Medium, High, Critical\n👤 **Agent** — Agent_A through Agent_H\n📌 **Claim Status** — Open, Closed, Pending, Denied, Under Review\n\nTry: "show me auto policies in the northeast" or "filter high risk claims"`,
    };
  }

  // ── SUMMARY ──
  if (/\b(summary|stats|overview|how many|total|count)\b/.test(text)) {
    const active = Object.entries(filters).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
    return {
      filters,
      reply: active.length
          ? `📊 Current filters active:\n${active.map(f => `• ${f}`).join("\n")}\n\nCharts are updated to reflect these filters.`
          : "📊 No filters active — showing all 2,000 records.",
    };
  }

  // ── REMOVE specific filter ──
  if (/\b(remove|clear|reset)\b/.test(text)) {
    if (text.includes("region"))  { filters.region = null;      replies.push("cleared region filter"); }
    if (text.includes("risk"))    { filters.riskLevel = null;    replies.push("cleared risk filter"); }
    if (text.includes("agent"))   { filters.agent = null;        replies.push("cleared agent filter"); }
    if (text.includes("policy"))  { filters.policyType = null;   replies.push("cleared policy type filter"); }
    if (text.includes("claim") || text.includes("status")) {
      filters.claimStatus = null;
      replies.push("cleared claim status filter");
    }
    if (replies.length > 0) {
      return { filters, reply: `✅ ${replies.join(", ")}.` };
    }
  }

  // ── POLICY TYPE ──
  const policyMatch = POLICY_TYPES.find(p => text.includes(p.toLowerCase()));
  if (policyMatch) { filters.policyType = policyMatch; replies.push(`policy type → **${policyMatch}**`); }

  // ── REGION ──
  const regionMatch = REGIONS.find(r => text.includes(r.toLowerCase()));
  if (regionMatch) { filters.region = regionMatch; replies.push(`region → **${regionMatch}**`); }

  // ── RISK LEVEL ──
  const riskMatch = RISK_LEVELS.find(r => text.includes(r.toLowerCase()));
  if (riskMatch) { filters.riskLevel = riskMatch; replies.push(`risk level → **${riskMatch}**`); }

  // ── AGENT ──
  const agentMatch = AGENTS.find(a => text.includes(a.toLowerCase()));
  if (agentMatch) { filters.agent = agentMatch; replies.push(`agent → **${agentMatch}**`); }

  // ── CLAIM STATUS ──
  const statusMatch = CLAIM_STATUSES.find(s => text.includes(s.toLowerCase()));
  if (statusMatch) { filters.claimStatus = statusMatch; replies.push(`claim status → **${statusMatch}**`); }

  if (replies.length > 0) {
    return {
      filters,
      reply: `✅ Filter applied — ${replies.join(", ")}.\nThe dashboard has been updated!`,
    };
  }

  // ── FALLBACK ──
  return {
    filters,
    reply: `🤔 I didn't recognise that filter. Try something like:\n• "Show auto policies"\n• "Filter by northeast region"\n• "High risk only"\n• "Agent_B data"\n\nType **help** to see all options.`,
  };
}

// ─────────────────────────────────────────────
// APPLY FILTERS to raw API data
// ─────────────────────────────────────────────
function applyFilters(data, filters, type) {
  if (!data) return data;
  const { policyType, region, riskLevel, agent, claimStatus } = filters;
  const hasFilter = policyType || region || riskLevel || agent || claimStatus;
  if (!hasFilter) return data;

  if (type === "policyTypes") return data.filter(d => !policyType || d.policy_type === policyType);
  if (type === "claimStatus") return data.filter(d => !claimStatus || d.claim_status === claimStatus);
  if (type === "agents")      return data.filter(d => !agent || d.agent === agent);
  if (type === "scatter")     return data.filter(d =>
      (!riskLevel || d.risk_level === riskLevel) && (!policyType || d.policy_type === policyType)
  );
  return data;
}

// ─────────────────────────────────────────────
// DATA HOOK
// ─────────────────────────────────────────────
function useData(endpoint) {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch(`${API}/${endpoint}`).then(r => r.json()).then(setData).catch(console.error);
  }, [endpoint]);
  return data;
}

// ─────────────────────────────────────────────
// UI COMPONENTS
// ─────────────────────────────────────────────
function KpiCard({ label, value, color, delay }) {
  return (
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12,
        padding: "18px 20px", position: "relative", overflow: "hidden",
        animation: `fadeUp 0.5s ease ${delay}s both` }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: color }} />
        <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10, color: C.muted,
          letterSpacing: "1.5px", textTransform: "uppercase", marginBottom: 8 }}>{label}</div>
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: -1, color }}>{value}</div>
      </div>
  );
}

function ChartCard({ title, children }) {
  return (
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14,
        padding: "20px 20px 12px", animation: "fadeUp 0.6s ease both" }}>
        <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, color: C.muted,
          letterSpacing: "1px", textTransform: "uppercase", marginBottom: 14 }}>{title}</div>
        {children}
      </div>
  );
}

function Section({ children }) {
  return (
      <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "28px 0 14px" }}>
      <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10,
        color: C.muted, letterSpacing: "2px", textTransform: "uppercase" }}>{children}</span>
        <div style={{ flex: 1, height: 1, background: C.border }} />
      </div>
  );
}

function Heatmap({ data }) {
  if (!data) return (
      <div style={{ height: 280, display: "flex", alignItems: "center",
        justifyContent: "center", color: C.muted }}>Loading…</div>
  );
  const regions    = Object.keys(data);
  const riskLevels = ["Low", "Medium", "High", "Critical"];
  const allVals    = regions.flatMap(r => riskLevels.map(l => data[r][l] || 0));
  const maxVal     = Math.max(...allVals);
  const cellColor  = v => {
    const t = v / maxVal;
    return `rgba(${Math.round(13+t*66)},${Math.round(17+t*141)},${Math.round(23+t*232)},${0.2+t*0.8})`;
  };
  return (
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse",
          fontFamily: "'JetBrains Mono',monospace", fontSize: 11 }}>
          <thead>
          <tr>
            <th style={{ color: C.muted, fontWeight: 400, padding: "4px 8px", textAlign: "left" }}>Region</th>
            {riskLevels.map(l => (
                <th key={l} style={{ color: RISK_COLOR[l], fontWeight: 600, padding: "4px 12px", textAlign: "center" }}>{l}</th>
            ))}
          </tr>
          </thead>
          <tbody>
          {regions.map(region => (
              <tr key={region}>
                <td style={{ color: C.text, padding: "5px 8px", fontWeight: 500 }}>{region}</td>
                {riskLevels.map(l => {
                  const v = data[region][l] || 0;
                  return (
                      <td key={l} style={{ padding: "4px 12px", textAlign: "center", borderRadius: 6,
                        background: cellColor(v), color: C.text,
                        fontWeight: v > maxVal * 0.6 ? 700 : 400 }}>{v}</td>
                  );
                })}
              </tr>
          ))}
          </tbody>
        </table>
      </div>
  );
}

// ─────────────────────────────────────────────
// CHAT MESSAGE
// ─────────────────────────────────────────────
function ChatMessage({ msg }) {
  const isBot = msg.role === "bot";
  const renderText = text => text.split("\n").map((line, i) => {
    const parts = line.split(/\*\*(.*?)\*\*/g);
    return (
        <div key={i} style={{ marginBottom: line === "" ? 6 : 2 }}>
          {parts.map((p, j) => j % 2 === 1
              ? <strong key={j} style={{ color: C.a1 }}>{p}</strong>
              : <span key={j}>{p}</span>)}
        </div>
    );
  });
  return (
      <div style={{ display: "flex", justifyContent: isBot ? "flex-start" : "flex-end", marginBottom: 12 }}>
        {isBot && (
            <div style={{ width: 28, height: 28, borderRadius: 8, flexShrink: 0, marginRight: 8, marginTop: 2,
              background: `linear-gradient(135deg,${C.a1},${C.a4})`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "'JetBrains Mono',monospace", fontSize: 10,
              fontWeight: 700, color: "#060910" }}>IQ</div>
        )}
        <div style={{ maxWidth: "80%", padding: "10px 14px",
          borderRadius: isBot ? "4px 12px 12px 12px" : "12px 4px 12px 12px",
          background: isBot ? C.card : `linear-gradient(135deg,${C.a1}22,${C.a4}22)`,
          border: `1px solid ${isBot ? C.border : C.a1+"44"}`,
          fontFamily: "'JetBrains Mono',monospace", fontSize: 12,
          color: C.text, lineHeight: 1.6 }}>
          {renderText(msg.text)}
          <div style={{ fontSize: 9, color: C.muted, marginTop: 4, textAlign: "right" }}>{msg.time}</div>
        </div>
      </div>
  );
}

// ─────────────────────────────────────────────
// CHATBOT PANEL
// ─────────────────────────────────────────────
function ChatbotPanel({ open, onClose, filters, onFiltersChange }) {
  const [messages, setMessages] = useState([{
    role: "bot",
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    text: `👋 Hi! I'm your InsuranceIQ assistant.\n\nI can filter the dashboard by:\n• **Policy Type** (Auto, Home, Life…)\n• **Region** (Northeast, West…)\n• **Risk Level** (Low, High, Critical…)\n• **Agent** (Agent_A through Agent_H)\n• **Claim Status** (Open, Closed…)\n\nType **help** to see all options, or just ask naturally!`,
  }]);
  const [input, setInput] = useState("");
  const bottomRef         = useRef(null);
  const inputRef          = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 320); }, [open]);

  function now() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function send(text) {
    const msg = (text || input).trim();
    if (!msg) return;
    setMessages(prev => [...prev, { role: "user", text: msg, time: now() }]);
    setInput("");
    setTimeout(() => {
      const { filters: newFilters, reply } = parseMessage(msg, filters);
      onFiltersChange(newFilters);
      setMessages(prev => [...prev, { role: "bot", text: reply, time: now() }]);
    }, 320);
  }

  const activeFilters = Object.entries(filters).filter(([, v]) => v);
  const suggestions   = ["Auto policies", "High risk", "Northeast", "Agent_A", "show summary", "reset"];

  return (
      <>
        {open && (
            <div onClick={onClose}
                 style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)",
                   zIndex: 199, backdropFilter: "blur(3px)" }} />
        )}
        <div style={{
          position: "fixed", top: 0, right: 0, bottom: 0, width: 390,
          background: "#080d16", borderLeft: `1px solid ${C.border}`,
          display: "flex", flexDirection: "column", zIndex: 200,
          transform: open ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.32s cubic-bezier(0.4,0,0.2,1)",
          boxShadow: open ? "-12px 0 48px rgba(0,0,0,0.6)" : "none",
        }}>

          {/* Header */}
          <div style={{ padding: "18px 20px", borderBottom: `1px solid ${C.border}`,
            display: "flex", alignItems: "center", justifyContent: "space-between",
            background: C.card, flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 10,
                background: `linear-gradient(135deg,${C.a1},${C.a4})`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: "'JetBrains Mono',monospace", fontWeight: 700,
                fontSize: 13, color: "#060910" }}>IQ</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: C.text }}>Dashboard Assistant</div>
                <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10, color: C.a2,
                  display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
                <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%",
                  background: C.a2, animation: "pulse 2s infinite" }} />
                  ONLINE · Rule-based filter engine
                </div>
              </div>
            </div>
            <button onClick={onClose}
                    style={{ background: "none", border: `1px solid ${C.border}`, color: C.muted,
                      borderRadius: 8, width: 32, height: 32, cursor: "pointer", fontSize: 18,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      transition: "all .15s" }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = C.a3; e.currentTarget.style.color = C.a3; }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.muted; }}>
              ×
            </button>
          </div>

          {/* Active filter badges */}
          {activeFilters.length > 0 && (
              <div style={{ padding: "10px 16px", borderBottom: `1px solid ${C.border}`,
                background: "#0a1020", flexShrink: 0 }}>
                <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 9,
                  color: C.muted, letterSpacing: 1, marginBottom: 6 }}>ACTIVE FILTERS</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {activeFilters.map(([key, val]) => (
                      <div key={key}
                           style={{ display: "inline-flex", alignItems: "center", gap: 5,
                             background: C.a1+"1a", border: `1px solid ${C.a1}44`,
                             borderRadius: 20, padding: "3px 10px",
                             fontFamily: "'JetBrains Mono',monospace", fontSize: 10, color: C.a1 }}>
                        <span style={{ color: C.muted }}>{key}:</span>{val}
                        <span onClick={() => onFiltersChange({ ...filters, [key]: null })}
                              style={{ cursor: "pointer", color: C.a3, fontWeight: 700,
                                fontSize: 13, lineHeight: 1, marginLeft: 2 }}>×</span>
                      </div>
                  ))}
                  <div onClick={() => onFiltersChange({ ...DEFAULT_FILTERS })}
                       style={{ cursor: "pointer", fontFamily: "'JetBrains Mono',monospace",
                         fontSize: 10, color: C.a3, padding: "3px 6px",
                         alignSelf: "center", textDecoration: "underline" }}>clear all</div>
                </div>
              </div>
          )}

          {/* Messages */}
          <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 8px" }}>
            {messages.map((msg, i) => <ChatMessage key={i} msg={msg} />)}
            <div ref={bottomRef} />
          </div>

          {/* Quick suggestion chips */}
          <div style={{ padding: "10px 14px", display: "flex", gap: 6, flexWrap: "wrap",
            borderTop: `1px solid ${C.border}`, flexShrink: 0 }}>
            {suggestions.map(s => (
                <button key={s} onClick={() => send(s)}
                        style={{ background: C.card, border: `1px solid ${C.border}`,
                          borderRadius: 20, padding: "4px 11px", cursor: "pointer",
                          fontFamily: "'JetBrains Mono',monospace", fontSize: 10,
                          color: C.muted, transition: "all .15s" }}
                        onMouseEnter={e => { e.currentTarget.style.borderColor = C.a1; e.currentTarget.style.color = C.a1; }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.color = C.muted; }}>
                  {s}
                </button>
            ))}
          </div>

          {/* Input row */}
          <div style={{ padding: "12px 16px", borderTop: `1px solid ${C.border}`,
            display: "flex", gap: 10, background: C.card, flexShrink: 0 }}>
            <input
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && send()}
                placeholder="e.g. show high risk auto in northeast…"
                style={{ flex: 1, background: "#0d1520", border: `1px solid ${C.border}`,
                  borderRadius: 10, padding: "10px 14px", color: C.text, fontSize: 12,
                  fontFamily: "'JetBrains Mono',monospace", outline: "none",
                  transition: "border-color .2s" }}
                onFocus={e => e.target.style.borderColor = C.a1}
                onBlur={e  => e.target.style.borderColor = C.border}
            />
            <button onClick={() => send()}
                    style={{ background: `linear-gradient(135deg,${C.a1},${C.a4})`,
                      border: "none", borderRadius: 10, width: 44, height: 44,
                      cursor: "pointer", color: "#060910", fontSize: 18,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontWeight: 700, flexShrink: 0, transition: "opacity .15s" }}
                    onMouseEnter={e => e.currentTarget.style.opacity = "0.85"}
                    onMouseLeave={e => e.currentTarget.style.opacity = "1"}>↑</button>
          </div>
        </div>
      </>
  );
}

// ─────────────────────────────────────────────
// MAIN APP
// ─────────────────────────────────────────────
export default function App() {
  const [chatOpen, setChatOpen] = useState(false);
  const [filters,  setFilters]  = useState({ ...DEFAULT_FILTERS });

  const rawKpis        = useData("kpis");
  const rawMonthly     = useData("monthly");
  const rawPolicyTypes = useData("policy-types");
  const rawClaimStatus = useData("claim-status");
  const rawRegionRisk  = useData("region-risk");
  const rawAgents      = useData("agents");
  const rawAgeGroups   = useData("age-groups");
  const rawScatter     = useData("scatter");

  const policyTypes = applyFilters(rawPolicyTypes, filters, "policyTypes");
  const claimStatus = applyFilters(rawClaimStatus, filters, "claimStatus");
  const agents      = applyFilters(rawAgents,      filters, "agents");
  const scatter     = applyFilters(rawScatter,     filters, "scatter");

  const ageData = rawAgeGroups
      ? Object.entries(rawAgeGroups)
          .map(([group, types]) => ({ group, ...types }))
          .sort((a, b) => ["18-29","30-44","45-59","60+"].indexOf(a.group) - ["18-29","30-44","45-59","60+"].indexOf(b.group))
      : [];

  const kpiCards = rawKpis ? [
    { label: "Total Policies", value: rawKpis.totalPolicies.toLocaleString(),           color: C.a1 },
    { label: "Total Premium",  value: `$${(rawKpis.totalPremium/1e6).toFixed(1)}M`,     color: C.a2 },
    { label: "Total Claims",   value: `$${(rawKpis.totalClaims/1e6).toFixed(1)}M`,      color: C.a3 },
    { label: "Avg Premium",    value: `$${rawKpis.avgPremium.toLocaleString()}`,         color: C.a5 },
    { label: "Claims Filed",   value: rawKpis.claimsFiled.toLocaleString(),              color: C.a4 },
    { label: "Claim Rate",     value: `${rawKpis.claimRate}%`,                           color: C.a6 },
  ] : [];

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  return (
      <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'Syne',sans-serif" }}>

        <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;700;800&family=JetBrains+Mono:wght@300;400;600&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: ${C.bg}; }
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes pulse  { 0%,100%{opacity:1} 50%{opacity:.3} }
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:${C.card}}
        ::-webkit-scrollbar-thumb{background:${C.border};border-radius:3px}
      `}</style>

        {/* ── HEADER ── */}
        <header style={{ padding: "22px 40px", borderBottom: `1px solid ${C.border}`,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          backdropFilter: "blur(12px)", position: "sticky", top: 0, zIndex: 100,
          background: "rgba(6,9,16,0.92)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ width: 38, height: 38, borderRadius: 10,
              background: `linear-gradient(135deg,${C.a1},${C.a4})`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "'JetBrains Mono',monospace", fontWeight: 700,
              fontSize: 15, color: "#060910" }}>IQ</div>
            <div>
              <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: -0.5 }}>InsuranceIQ</div>
              <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10,
                color: C.muted, letterSpacing: 1, marginTop: 2 }}>
                ANALYTICS DASHBOARD · NODE.JS + REACT
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {activeFilterCount > 0 && (
                <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11,
                  display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ background: C.a5+"22", border: `1px solid ${C.a5}55`,
                borderRadius: 20, padding: "3px 12px", color: C.a5 }}>
                {activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""} active
              </span>
                  <span onClick={() => setFilters({ ...DEFAULT_FILTERS })}
                        style={{ cursor: "pointer", color: C.a3, textDecoration: "underline",
                          fontSize: 11, fontFamily: "'JetBrains Mono',monospace" }}>clear</span>
                </div>
            )}

            <button onClick={() => setChatOpen(o => !o)}
                    style={{ display: "flex", alignItems: "center", gap: 8,
                      background: chatOpen ? C.a1+"22" : C.card,
                      border: `1px solid ${chatOpen ? C.a1 : C.border}`,
                      borderRadius: 10, padding: "9px 18px", cursor: "pointer",
                      color: chatOpen ? C.a1 : C.text, transition: "all .2s",
                      fontFamily: "'JetBrains Mono',monospace", fontSize: 12 }}>
              <span style={{ fontSize: 15 }}>💬</span>
              Ask Dashboard
              {activeFilterCount > 0 && (
                  <span style={{ background: C.a1, color: "#060910", borderRadius: "50%",
                    width: 18, height: 18, display: "flex", alignItems: "center",
                    justifyContent: "center", fontSize: 10, fontWeight: 700 }}>
                {activeFilterCount}
              </span>
              )}
            </button>

            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10,
              color: C.muted, textAlign: "right", lineHeight: 1.9 }}>
              <div>
              <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%",
                background: C.a2, marginRight: 6, animation: "pulse 2s infinite" }} />
                LIVE · Express API :3001
              </div>
              <div>Source: insurance_policies (dummy SSMS)</div>
            </div>
          </div>
        </header>

        {/* ── MAIN ── */}
        <main style={{ maxWidth: 1560, margin: "0 auto", padding: "28px 40px 60px" }}>

          <Section>Key Performance Indicators</Section>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 14, marginBottom: 8 }}>
            {kpiCards.map((k, i) => <KpiCard key={k.label} {...k} delay={i*0.06} />)}
          </div>

          <Section>Revenue & Portfolio Mix</Section>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
            <ChartCard title="Monthly Premium Revenue & Policy Count">
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={rawMonthly || []}>
                  {GRID}
                  <XAxis dataKey="month" tick={axisStyle} interval={2} />
                  <YAxis yAxisId="left" tickFormatter={fmt} tick={axisStyle} />
                  <YAxis yAxisId="right" orientation="right" tick={axisStyle} />
                  <Tooltip {...tooltipStyle} formatter={(v,n)=>[n==="total_premium"?fmt(v):v,n==="total_premium"?"Premium":"Policies"]} />
                  <Legend wrapperStyle={{ fontFamily:"'JetBrains Mono',monospace",fontSize:11,color:C.muted }} />
                  <Bar yAxisId="left" dataKey="total_premium" name="Premium" fill={C.a1} opacity={0.8} radius={[3,3,0,0]} />
                  <Line yAxisId="right" type="monotone" dataKey="policy_count" name="Policies" stroke={C.a2} strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Premium vs Claims by Policy Type">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={policyTypes || []}>
                  {GRID}
                  <XAxis dataKey="policy_type" tick={axisStyle} />
                  <YAxis tickFormatter={fmt} tick={axisStyle} />
                  <Tooltip {...tooltipStyle} formatter={v=>fmt(v)} />
                  <Legend wrapperStyle={{ fontFamily:"'JetBrains Mono',monospace",fontSize:11,color:C.muted }} />
                  <Bar dataKey="total_premium" name="Premium" fill={C.a1} radius={[3,3,0,0]} />
                  <Bar dataKey="total_claims"  name="Claims"  fill={C.a3} radius={[3,3,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <Section>Claims & Risk Analysis</Section>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr 1.6fr", gap: 18, marginBottom: 18 }}>
            <ChartCard title="Claim Status Distribution">
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={claimStatus || []} dataKey="count" nameKey="claim_status"
                       cx="50%" cy="50%" innerRadius="48%" outerRadius="72%" paddingAngle={3} strokeWidth={0}>
                    {(claimStatus || []).map((_, i) => <Cell key={i} fill={COLORS[i%COLORS.length]} />)}
                  </Pie>
                  <Tooltip {...tooltipStyle} />
                  <Legend wrapperStyle={{ fontFamily:"'JetBrains Mono',monospace",fontSize:11,color:C.muted }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Region × Risk Level Heatmap">
              <div style={{ paddingTop: 8 }}><Heatmap data={rawRegionRisk} /></div>
            </ChartCard>

            <ChartCard title="Agent Performance & Loss Ratio">
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={agents || []}>
                  {GRID}
                  <XAxis dataKey="agent" tick={axisStyle} />
                  <YAxis yAxisId="left" tickFormatter={fmt} tick={axisStyle} />
                  <YAxis yAxisId="right" orientation="right" tick={{...axisStyle,fill:C.a5}} unit="%" />
                  <Tooltip {...tooltipStyle} formatter={(v,n)=>[n==="total_premium"?fmt(v):`${v}%`,n==="total_premium"?"Premium":"Loss Ratio"]} />
                  <Legend wrapperStyle={{ fontFamily:"'JetBrains Mono',monospace",fontSize:11,color:C.muted }} />
                  <Bar yAxisId="left" dataKey="total_premium" name="Total Premium" fill={C.a2} radius={[3,3,0,0]} opacity={0.8} />
                  <Line yAxisId="right" type="monotone" dataKey="loss_ratio" name="Loss Ratio %" stroke={C.a5} strokeWidth={2.5} dot={{fill:C.a5,r:4}} />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <Section>Customer Demographics</Section>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
            <ChartCard title="Policies by Age Group & Type">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={ageData}>
                  {GRID}
                  <XAxis dataKey="group" tick={axisStyle} />
                  <YAxis tick={axisStyle} />
                  <Tooltip {...tooltipStyle} />
                  <Legend wrapperStyle={{ fontFamily:"'JetBrains Mono',monospace",fontSize:11,color:C.muted }} />
                  {POLICY_TYPES.map((pt,i) => <Bar key={pt} dataKey={pt} stackId="a" fill={COLORS[i%COLORS.length]} />)}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Credit Score vs Claim Amount">
              <ResponsiveContainer width="100%" height={280}>
                <ScatterChart>
                  {GRID}
                  <XAxis dataKey="credit_score" name="Credit Score" tick={axisStyle}
                         label={{value:"Credit Score",position:"insideBottom",offset:-2,fill:C.muted,fontSize:10}} />
                  <YAxis dataKey="claim_amount" name="Claim Amount" tickFormatter={fmt} tick={axisStyle} />
                  <Tooltip {...tooltipStyle} cursor={{strokeDasharray:"3 3"}}
                           formatter={(v,n)=>[n==="claim_amount"?fmt(v):v,n==="claim_amount"?"Claim":"Credit"]} />
                  <Legend wrapperStyle={{ fontFamily:"'JetBrains Mono',monospace",fontSize:11,color:C.muted }} />
                  {Object.entries(RISK_COLOR).map(([risk,color]) => (
                      <Scatter key={risk} name={risk} data={(scatter||[]).filter(d=>d.risk_level===risk)}
                               fill={color} opacity={0.65} r={3} />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <Section>Growth Trend</Section>
          <ChartCard title="Cumulative Premium Revenue Over Time">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={rawMonthly || []}>
                {GRID}
                <defs>
                  <linearGradient id="cumGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={C.a4} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={C.a4} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={axisStyle} interval={2} />
                <YAxis tickFormatter={fmt} tick={axisStyle} />
                <Tooltip {...tooltipStyle} formatter={v=>[fmt(v),"Cumulative"]} />
                <Area type="monotone" dataKey="cumulative" stroke={C.a4} strokeWidth={2.5}
                      fill="url(#cumGrad)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

        </main>

        <footer style={{ borderTop:`1px solid ${C.border}`, padding:"18px 40px",
          textAlign:"center", fontFamily:"'JetBrains Mono',monospace",
          fontSize:11, color:C.muted }}>
          Powered by <span style={{color:C.a1}}>Node.js + Express</span> ·{" "}
          <span style={{color:C.a2}}>React + Recharts</span> ·{" "}
          Data source: <span style={{color:C.a4}}>SSMS / SQL Server</span>
        </footer>

        <ChatbotPanel open={chatOpen} onClose={() => setChatOpen(false)}
                      filters={filters} onFiltersChange={setFilters} />
      </div>
  );
}