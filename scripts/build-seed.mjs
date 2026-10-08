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
// The rooms were shifted down one floor after allocation: 101 → 001, 201 → 101, 301 → 201, 401 → 301.
const ROOM_SHIFT = { '101': '001', '201': '101', '301': '201', '401': '301' };
const shiftRoom = (venue) => venue.replace(/(\d+)\s*$/, (m) => ROOM_SHIFT[m] ?? m);

// ---------- teams + members ----------
const master = readCsv('DQ3.0 - Final_Master.csv');
const teams = [];
const members = [];
const byId = new Map();
for (const r of master) {
  if (!byId.has(r['Team ID'])) {
    const t = { id: r['Team ID'], name: r['Team Name'], track: r['Problem Statement'], venue: shiftRoom(r['Venue']), size: 0 };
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
// Round 2 criteria: [title, weight %, Mandatory/Bonus, description]. Each is marked 0–10; the total is weighted to 100.
const C = (track, list) => list.map(([title, weight, kind, desc], i) => ({ track, no: i + 1, title, weight, kind, desc }));
const criteria = [
  ...C('DQWL', [
    ['Insight Accuracy and Usefulness', 25, '', 'Correctness of skill verification, scoring, and role-fit results, and how useful the guidance is to a student.'],
    ['Technical Depth', 20, '', 'Quality of data ingestion, analysis pipeline, AI and NLP techniques, and overall architecture.'],
    ['UI and Demo Impact', 20, '', 'Clarity, polish, and visual impact of the dashboards, charts, and live demonstration.'],
    ['Explainability and Fairness', 15, '', 'How clearly the system explains its scores and how well it avoids bias.'],
    ['Privacy and Responsible Data Handling', 10, '', 'Consent flow, data minimisation, and compliance with the annexure rules.'],
    ['Creativity and Innovation', 10, '', 'Originality of features, such as the mock-interview bot, roadmap design, or recruiter insights.'],
  ]),
  ...C('DQBH', [
    ['Full-Stack Development', 25, 'Mandatory', 'Evaluation of frontend implementation, backend architecture, API design, database modeling, authentication, authorization, validation, business logic, error handling, and complete end-to-end functionality.'],
    ['Service Workflow & Business Logic', 25, 'Mandatory', 'Evaluation of the service-request lifecycle, machine management, technician assignment, resource management, dependencies, approvals, status transitions, reassignment, conflict handling, verification, and service history.'],
    ['Architecture, Security & Data Integrity', 20, 'Mandatory', 'Evaluation of application architecture, modularity, database consistency, concurrency handling, security, scalability, performance, testing, maintainability, and reliability.'],
    ['User Experience', 15, 'Mandatory', 'Evaluation of usability, responsive design, navigation, dashboards, forms, notifications, error handling, and ease of managing service requests.'],
    ['Advanced Technology Integration', 5, 'Bonus', 'Additional consideration for meaningful implementation of mobile applications, AI/ML, predictive maintenance, IoT, real-time communication, maps, analytics, optimization, intelligent document processing, or blockchain.'],
    ['Innovation, Scalability & Deployment', 10, 'Bonus', 'Additional consideration for cloud deployment, CI/CD, offline functionality, event-driven architecture, intelligent automation, monitoring, observability, fault tolerance, and innovative features that provide measurable value to the platform.'],
  ]),
  ...C('DQCL', [
    ['Benchmark Accuracy', 50, '', 'Your hidden-set SLX ParseBench score, computed automatically. You must beat the baseline to qualify.'],
    ['Efficiency and Deployability', 15, '', 'Pages per minute and cost per 1,000 pages in the scoring run, plus whether the parser can run fully self-hosted on commercially usable licences, so customer documents never leave our servers.'],
    ['Architecture and Code Quality', 10, '', 'Clean separation of detection, extraction and assembly; swappable extractors; tests; a reproducible build.'],
    ['Reproducibility', 10, '', 'Our re-run of your code matches your submitted hidden-set score to within one point.'],
    ['Self-Awareness', 5, '', 'How well your per-block confidence separates right blocks from wrong ones, measured against the test outcomes.'],
    ['Demo and Failure Analysis', 10, '', 'A clear live demo on files we hand you on the spot, and an honest account of where your parser still fails and why.'],
  ]),
  ...C('DQNM', [
    ['Student Career Profiling & Matching', 25, 'Mandatory', 'Evaluation of the system’s ability to collect, analyze, normalize, and interpret student inputs including interests, competencies, personality traits, learning styles, motivation, risk appetite, growth mindset, and career aspirations to generate a meaningful career-match score and identify suitable career paths.'],
    ['Parent, Financial & Constraint Analysis', 20, 'Mandatory', 'Evaluation of parent/student input integration, financial affordability analysis, education-cost estimation, scholarships, family constraints, parent–student expectation conflicts, risk tolerance, and calculation of financial viability for the recommended career or course.'],
    ['Career & Job Market Intelligence', 20, 'Mandatory', 'Evaluation of integration and analysis of industry growth, hiring demand, salary trends, geographic opportunities, automation/disruption risk, skill demand, qualification requirements, and other market factors to determine the real-world viability of career options.'],
    ['PRISM Engine, Algorithms & Decision Logic', 20, 'Mandatory', 'Evaluation of the underlying architecture, mathematical models, formulas, feature engineering, vectorization, normalization, scoring mechanisms, weighting strategies, aggregation logic, and explainability used to transform multiple student, parent, financial, and market inputs into reliable career recommendations.'],
    ['User Experience, Visualization & Recommendation Clarity', 10, 'Mandatory', 'Evaluation of UI/UX, dashboards, forms, responsiveness, data visualization, career comparisons, financial breakdowns, career roadmaps, recommendation explanations, and overall ease of understanding and interacting with the PRISM Engine for students, parents, and other stakeholders.'],
    ['Advanced Technology, Real-Time Intelligence & Scalability', 5, 'Bonus', 'Additional consideration for meaningful implementation of AI/ML, real-time job-market data, predictive analytics, recommendation systems, LLM-based guidance, intelligent document processing, external API/data integration, cloud deployment, multilingual support, explainable AI, adaptive recommendations, or other innovative technologies that improve the accuracy, scalability, and practical value of the PRISM Engine.'],
  ]),
  ...C('DQPS', [
    ['Multi-Source Data Engineering & Intelligence Layer', 20, 'Mandatory', 'Evaluation of the system’s ability to ingest, reconcile, normalize, and process data from advertising platforms, sales, products, pricing, inventory, audiences, creatives, and other relevant sources, while transforming fragmented data into reliable business signals for downstream intelligence.'],
    ['AI/ML Prediction & Opportunity Identification', 20, 'Mandatory', 'Evaluation of predictive models and intelligence mechanisms used to identify high-potential advertising opportunities, including product selection, audience targeting, creative performance, campaign outcomes, profitability, and future performance before advertising spend is committed.'],
    ['Automated Diagnosis & Root-Cause Analysis', 15, 'Mandatory', 'Evaluation of the system’s ability to detect significant changes in advertising performance, identify the underlying causes across campaigns, products, pricing, inventory, competitors, and sales, and generate actionable explanations rather than simply presenting analytics or visualizations.'],
    ['Decision Intelligence & Next-Best-Action Engine', 20, 'Mandatory', 'Evaluation of the system’s ability to reason across multiple business variables and constraints and convert predictions and diagnoses into optimized decisions, such as budget allocation, campaign adjustments, product promotion, audience selection, creative selection, or other actions that maximize profitable growth.'],
    ['End-to-End Workflow, Feedback & Continuous Learning', 15, 'Mandatory', 'Evaluation of the complete Data → Intelligence → Reasoning → Decision → Action → Feedback → Learning pipeline, including execution of recommendations, outcome tracking, attribution, feedback incorporation, model updates, experimentation, and mechanisms that allow the system to continuously improve its decisions over time.'],
    ['AI-Native Architecture, Scalability & Innovation', 10, 'Bonus', 'Additional consideration for innovative use of AI agents, LLMs, recommendation systems, causal inference, reinforcement learning, knowledge graphs, optimization algorithms, real-time intelligence, event-driven architecture, automated experimentation, cloud scalability, observability, and other technologies that create measurable business value beyond a conventional analytics dashboard.'],
  ]),
];
for (const code of new Set(criteria.map((c) => c.track))) {
  const sum = criteria.filter((c) => c.track === code).reduce((a, c) => a + c.weight, 0);
  if (sum !== 100) throw new Error(`${code} weights add up to ${sum}, not 100`);
}

// ---------- default panels: one per track block per room, queued in seat order ----------
const ROOMS = ['001', '101', '201', '301'];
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
