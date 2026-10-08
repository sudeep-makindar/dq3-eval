// Builds data/seed.json from the files in inputs/: teams, members, Round 1 scores,
// tracks, Round 2 criteria and a default panel layout with generated passwords.
// Run: npm run seed:build   (re-running keeps existing panel passwords)

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const IN = (f) => path.join(ROOT, 'inputs', f);
const OUT = path.join(ROOT, 'data', 'seed.json');

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ''));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
const readCsv = (f) => parseCsv(fs.readFileSync(IN(f), 'utf8'));

// ---------- teams + members ----------
const master = readCsv('DQ3.0 - Final_Master.csv');
const teams = [];
const members = [];
const byId = new Map();
for (const r of master) {
  if (!byId.has(r['Team ID'])) {
    const t = { id: r['Team ID'], name: r['Team Name'], track: r['Problem Statement'], venue: r['Venue'], size: 0 };
    byId.set(t.id, t);
    teams.push(t);
  }
  byId.get(r['Team ID']).size++;
  members.push({
    teamId: r['Team ID'], name: r['Name'], role: r['Role'], reg: r['Registration Number'],
    email: r['Email'], phone: r['Phone'], college: r['College'],
  });
}
teams.sort((a, b) => a.id.localeCompare(b.id));

// ---------- round 1 ----------
const r1 = readCsv('round1_final_sheet.csv').map((r) => ({
  teamId: r['Team ID'],
  c: [1, 2, 3, 4, 5, 6].map((i) => (r[`R1 C${i}`] === '' ? null : Number(r[`R1 C${i}`]))),
  total: r['R1 Total (/60)'] === '' ? null : Number(r['R1 Total (/60)']),
  ppt: r['PPT Link'] || '',
}));

// ---------- tracks + criteria (written from each problem statement; editable in the sheet) ----------
const tracks = [
  { code: 'DQCL', title: 'ParseAnything: High-Fidelity Universal Document Ingestion Engine', pdf: '/ps/DQCL.pdf' },
  { code: 'DQBH', title: 'Next-Generation Activity Management Platform for Industrial Equipment Services', pdf: '/ps/DQBH.pdf' },
  { code: 'DQPS', title: 'Next-Generation Autonomous D2C Advertising Intelligence & Decision Engine', pdf: '/ps/DQPS.pdf' },
  { code: 'DQNM', title: 'PRISM Engine: Multi-Dimensional STEAM Career Guidance & Hyper-Local Innovation Platform', pdf: '/ps/DQNM.pdf' },
  { code: 'DQWL', title: 'CareerLens: An AI-Powered Employability and Career Readiness Analyzer', pdf: '/ps/DQWL.pdf' },
];
const C = (track, list) => list.map(([title, desc], i) => ({ track, no: i + 1, title, desc }));
const criteria = [
  ...C('DQCL', [
    ['Format Coverage', 'One entry point for digital and scanned PDFs, images, spreadsheets and presentations.'],
    ['Detect & Route', 'Detects page regions (text, scan, table, chart, equation) and routes each to the right extractor.'],
    ['Structure & Reading Order', 'Typed semantic blocks, correct multi-column reading order and merged cross-page tables.'],
    ['Tables, Figures & Math', 'Tables, charts and equations extracted as usable structured data, not placeholders.'],
    ['Provenance, Confidence & Fail-Safe', 'Bounding boxes, per-block confidence, flags ambiguity, structured errors within 60 s.'],
    ['Production Readiness', 'Throughput, cost per 1k pages, self-hostable deployment and a working demo.'],
  ]),
  ...C('DQBH', [
    ['Service Request Lifecycle', 'Create, validate (eligibility, priority, site, skills, parts), approve, track and close requests.'],
    ['Technician & Resource Allocation', 'Routes work by availability, location and skills; reserves parts and resources.'],
    ['Exceptions & Reassignment', 'Handles dropouts, missing parts and SLA breaches with flags, alerts and instant reassignment.'],
    ['Visibility & Audit Trail', 'Real-time dashboards for pending and active work, completion verification and service history.'],
    ['Full-Stack Engineering', 'Working frontend, backend, database, authentication and roles, APIs and notifications.'],
    ['Extensibility & Demo', 'Architecture ready for mobile, AI/ML, IoT, maps and more; convincing end-to-end demo.'],
  ]),
  ...C('DQPS', [
    ['Ingestion & Reconciliation', 'Unifies ad spend, sales, inventory, margins and creative data into one schema.'],
    ['Anomaly & Root-Cause Diagnosis', 'Detects performance shifts and surfaces the probable drivers behind them.'],
    ['Predictive Opportunity Scoring', 'Predicts winning products, audiences and creatives before spend happens.'],
    ['Actionable Budget Decisions', 'Prioritised, margin- and inventory-aware budget and campaign recommendations.'],
    ['Execution & Closed-Loop Learning', 'Executes approved changes and learns from measured outcomes.'],
    ['AI-Native Design & Demo', 'Agentic / causal reasoning that goes beyond dashboards; working demo.'],
  ]),
  ...C('DQNM', [
    ['Student Psychometrics', 'Assesses aptitude, cognitive preferences and interest indicators.'],
    ['Family & Financial Constraints', 'Captures affordability and risk appetite; financial constraint solver.'],
    ['Normalisation & Conflict Index', 'Normalised composite scores and a parent–student conflict index.'],
    ['Labour-Market & Hyper-Local Fit', 'Aligns profiles with job demand, geography and STEAM innovation opportunities.'],
    ['Career Roadmap & Pathways', 'Recommends careers, highlights gaps, exams, scholarships and next steps.'],
    ['Explainability, UX & Demo', 'Clear, explainable outputs for students and parents; working demo.'],
  ]),
  ...C('DQWL', [
    ['Multi-Source Profile Ingestion', 'Takes a resume plus GitHub, portfolio and professional profile links.'],
    ['Evidence Verification', 'Cross-checks claimed skills against real proof of work.'],
    ['Explainable Readiness Score', 'A Job Readiness Score where every point is explained.'],
    ['Skill Gaps & Role Fit', 'Maps strengths and missing skills against target roles.'],
    ['Personalised Roadmap', 'Concrete, step-by-step improvement plan with milestones.'],
    ['Placement Insights & Demo', 'Batch-level insights for placement teams; working prototype.'],
  ]),
];

// ---------- default panels: one per track block per room, queued in seat order ----------
const ROOMS = ['101', '201', '301', '401'];
const seat = new Map(readCsv('DQ3.0 - Venue_Allocation.csv').map((r) => [r['Team ID'], r]));
const seatOrder = (id) => {
  const s = seat.get(id);
  if (!s) return 9000 + Number(id.slice(-3)); // seated later (on-spot): after everyone, by number
  return s['Seat Type'] === 'Table' ? Number(s['Table No']) : 100 + Number(s['Bench Column']) * 100 + Number(s['Row Start']);
};
const WORDS = ['tiger', 'mango', 'comet', 'pixel', 'falcon', 'nova', 'cobra', 'lotus', 'orbit', 'rocket', 'ember', 'zephyr'];
const oldPasswords = fs.existsSync(OUT) ? Object.fromEntries(JSON.parse(fs.readFileSync(OUT, 'utf8')).panels.map((p) => [p.id, p.password])) : {};
const panels = [];
for (const room of ROOMS) {
  const inRoom = teams.filter((t) => t.venue.endsWith(room)).sort((a, b) => seatOrder(a.id) - seatOrder(b.id));
  for (const t of inRoom) {
    const last = panels[panels.length - 1];
    if (last && last.venue.endsWith(room) && last.track === t.track) last.teams.push(t.id);
    else panels.push({ id: '', venue: t.venue, track: t.track, teams: [t.id], password: '' });
  }
}
panels.forEach((p, i) => {
  p.id = `P${i + 1}`;
  p.password = oldPasswords[p.id] || `${WORDS[crypto.randomInt(WORDS.length)]}${crypto.randomInt(1000, 10000)}`;
  delete p.track;
});

const seed = { generatedAt: new Date().toISOString(), teams, members, r1, tracks, criteria, panels, links: [] };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(seed, null, 2));

console.log(`teams ${teams.length} | members ${members.length} | r1 ${r1.length} | criteria ${criteria.length}`);
for (const p of panels) console.log(`${p.id}  ${p.venue}  ${String(p.teams.length).padStart(2)} teams  ${p.teams[0]} … ${p.teams.at(-1)}  password: ${p.password}`);
