// server.js — Insurance Dashboard API (Node.js + Express)
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// ─────────────────────────────────────────────
// DUMMY DATA GENERATION  (mirrors SSMS schema)
// ─────────────────────────────────────────────
const POLICY_TYPES   = ["Auto", "Home", "Life", "Health", "Commercial", "Travel"];
const CLAIM_STATUSES = ["Open", "Closed", "Pending", "Denied", "Under Review"];
const AGENTS         = ["Agent_A","Agent_B","Agent_C","Agent_D","Agent_E","Agent_F","Agent_G","Agent_H"];
const REGIONS        = ["Northeast","Southeast","Midwest","Southwest","West","Northwest"];
const RISK_LEVELS    = ["Low","Medium","High","Critical"];

function seededRand(seed) {
  let s = seed;
  return () => { s = (s * 16807 + 0) % 2147483647; return (s - 1) / 2147483646; };
}
const rand = seededRand(42);

function randInt(min, max) { return Math.floor(rand() * (max - min + 1)) + min; }
function randFloat(min, max) { return +(rand() * (max - min) + min).toFixed(2); }
function randChoice(arr) { return arr[Math.floor(rand() * arr.length)]; }
function randomDate(sy = 2022, ey = 2024) {
  const start = new Date(sy, 0, 1).getTime();
  const end   = new Date(ey, 11, 31).getTime();
  return new Date(start + rand() * (end - start)).toISOString().slice(0, 10);
}

const records = Array.from({ length: 2000 }, (_, i) => {
  const policyType  = randChoice(POLICY_TYPES);
  const premium     = randFloat(500, 15000);
  const hasClaim    = rand() > 0.35;
  const claimAmount = hasClaim ? randFloat(0, premium * 3) : 0;
  return {
    id:           i + 1,
    policy_id:    `POL-${String(i + 1).padStart(5, "0")}`,
    policy_type:  policyType,
    agent:        randChoice(AGENTS),
    region:       randChoice(REGIONS),
    risk_level:   randChoice(RISK_LEVELS),
    premium:      premium,
    claim_amount: claimAmount,
    claim_status: hasClaim ? randChoice(CLAIM_STATUSES) : "N/A",
    policy_date:  randomDate(2022, 2024),
    claim_date:   randomDate(2022, 2024),
    has_claim:    hasClaim,
    customer_age: randInt(18, 80),
    credit_score: randInt(300, 850),
  };
});

// ─────────────────────────────────────────────
// AGGREGATION HELPERS
// ─────────────────────────────────────────────
function groupBy(data, key) {
  return data.reduce((acc, row) => {
    const k = row[key];
    if (!acc[k]) acc[k] = [];
    acc[k].push(row);
    return acc;
  }, {});
}

// ─────────────────────────────────────────────
// API ROUTES
// ─────────────────────────────────────────────

// KPIs
app.get("/api/kpis", (_, res) => {
  const totalPolicies = records.length;
  const totalPremium  = records.reduce((s, r) => s + r.premium, 0);
  const totalClaims   = records.reduce((s, r) => s + r.claim_amount, 0);
  const claimsFiled   = records.filter(r => r.has_claim).length;
  res.json({
    totalPolicies,
    totalPremium:  +totalPremium.toFixed(2),
    totalClaims:   +totalClaims.toFixed(2),
    avgPremium:    +(totalPremium / totalPolicies).toFixed(2),
    claimsFiled,
    claimRate:     +((claimsFiled / totalPolicies) * 100).toFixed(1),
  });
});

// Monthly premium + policy count
app.get("/api/monthly", (_, res) => {
  const byMonth = groupBy(records, r => r.policy_date.slice(0, 7));
  const months  = Object.keys(byMonth).sort();
  let cumulative = 0;
  const data = months.map(month => {
    const rows = byMonth[month];
    const premium = rows.reduce((s, r) => s + r.premium, 0);
    cumulative += premium;
    return { month, total_premium: +premium.toFixed(2), policy_count: rows.length, cumulative: +cumulative.toFixed(2) };
  });
  res.json(data);
});

// Policy type breakdown
app.get("/api/policy-types", (_, res) => {
  const byType = groupBy(records, "policy_type");
  const data = Object.entries(byType).map(([type, rows]) => ({
    policy_type:   type,
    count:         rows.length,
    total_premium: +rows.reduce((s, r) => s + r.premium, 0).toFixed(2),
    total_claims:  +rows.reduce((s, r) => s + r.claim_amount, 0).toFixed(2),
  }));
  res.json(data.sort((a, b) => b.count - a.count));
});

// Claim status
app.get("/api/claim-status", (_, res) => {
  const claimed  = records.filter(r => r.has_claim);
  const byStatus = groupBy(claimed, "claim_status");
  res.json(Object.entries(byStatus).map(([status, rows]) => ({
    claim_status: status, count: rows.length
  })).sort((a, b) => b.count - a.count));
});

// Region × risk heatmap
app.get("/api/region-risk", (_, res) => {
  const result = {};
  REGIONS.forEach(r => { result[r] = {}; RISK_LEVELS.forEach(l => { result[r][l] = 0; }); });
  records.forEach(r => { result[r.region][r.risk_level]++; });
  res.json(result);
});

// Agent performance
app.get("/api/agents", (_, res) => {
  const byAgent = groupBy(records, "agent");
  const data = Object.entries(byAgent).map(([agent, rows]) => {
    const premium = rows.reduce((s, r) => s + r.premium, 0);
    const claims  = rows.reduce((s, r) => s + r.claim_amount, 0);
    return {
      agent,
      total_premium: +premium.toFixed(2),
      total_claims:  +claims.toFixed(2),
      policies:      rows.length,
      loss_ratio:    +(claims / premium * 100).toFixed(2),
    };
  });
  res.json(data.sort((a, b) => b.total_premium - a.total_premium));
});

// Age group × policy type
app.get("/api/age-groups", (_, res) => {
  function ageGroup(age) {
    if (age < 30) return "18-29";
    if (age < 45) return "30-44";
    if (age < 60) return "45-59";
    return "60+";
  }
  const result = {};
  records.forEach(r => {
    const g = ageGroup(r.customer_age);
    if (!result[g]) result[g] = {};
    result[g][r.policy_type] = (result[g][r.policy_type] || 0) + 1;
  });
  res.json(result);
});

// Credit score scatter (sampled)
app.get("/api/scatter", (_, res) => {
  const claimed = records.filter(r => r.has_claim).slice(0, 400);
  res.json(claimed.map(r => ({
    credit_score: r.credit_score,
    claim_amount: r.claim_amount,
    risk_level:   r.risk_level,
    policy_type:  r.policy_type,
  })));
});

// ─────────────────────────────────────────────
const PORT = 3001;
app.listen(PORT, () => {
  console.log(`\n${"=".repeat(50)}`);
  console.log("  InsuranceIQ API — Node.js + Express");
  console.log(`${"=".repeat(50)}`);
  console.log(`  Records   : 2,000 (simulated SSMS data)`);
  console.log(`  API base  : http://localhost:${PORT}/api`);
  console.log(`${"=".repeat(50)}\n`);
});
