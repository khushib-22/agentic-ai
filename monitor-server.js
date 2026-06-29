#!/usr/bin/env node
// Agentic System Monitor — zero dependencies (Node built-ins only)
// Pushes updates via Server-Sent Events; fs.watch triggers broadcast on file change.
// Usage: node monitor-server.js  →  open http://localhost:4321

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = 4321;
const ROOT = __dirname;
const STATE_FILE = path.join(ROOT, "STATE.md");
const EVENTS_FILE = path.join(ROOT, ".agentic", "events.log");

// ── parsers ────────────────────────────────────────────────────────────────

function parseState() {
  if (!fs.existsSync(STATE_FILE)) return [];
  return fs
    .readFileSync(STATE_FILE, "utf8")
    .split("\n")
    .filter((l) => /^\|\s*T\d+/.test(l))
    .map((l) => {
      const c = l.split("|").map((s) => s.trim());
      // STATE.md column order: | ID | Agent | Task | Status | Depends on |
      // c[1]=ID  c[2]=Agent  c[3]=Task  c[4]=Status  c[5]=Deps
      const rawStatus = (c[4] || "pending").toLowerCase().replace(/[ \t_]+/g, "-");
      return {
        id:     c[1] || "",
        agent:  c[2] || "",
        task:   (c[3] || "")
          .replace(/`[^`]*`/g, (s) => s.slice(1, -1))
          .substring(0, 70),
        status: rawStatus,
        deps:   c[5] || "",
      };
    })
    .filter((t) => t.id);
}

function parseEvents() {
  if (!fs.existsSync(EVENTS_FILE)) return [];
  const lines = fs
    .readFileSync(EVENTS_FILE, "utf8")
    .trim()
    .split("\n")
    .filter((l) => l.trim());
  return lines
    .slice(-40)
    .reverse()
    .map((line) => {
      const p = line.split(" ");
      return { ts: p[0] || "", type: p[1] || "", name: p.slice(2).join(" ") };
    });
}

function buildPayload() {
  const tasks = parseState();
  const events = parseEvents();
  const activeAgent = events.find((e) => e.type === "AGENT")?.name || "";
  const activeSkill = events.find((e) => e.type === "SKILL")?.name || "";
  return { tasks, events, activeAgent, activeSkill };
}

// ── SSE registry ───────────────────────────────────────────────────────────

const sseClients = new Set();

function broadcast() {
  if (sseClients.size === 0) return;
  const msg = `data: ${JSON.stringify(buildPayload())}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Debounce: coalesce rapid fs.watch firings (editors write + rename temp files)
let broadcastTimer = null;
function scheduleBroadcast() {
  clearTimeout(broadcastTimer);
  broadcastTimer = setTimeout(broadcast, 60);
}

// Heartbeat comment keeps the connection alive through proxies / nginx
setInterval(() => {
  for (const res of sseClients) {
    try {
      res.write(": ping\n\n");
    } catch {
      sseClients.delete(res);
    }
  }
}, 25_000);

// ── file watching ──────────────────────────────────────────────────────────

function watchFiles() {
  // Direct file watches — most reliable on Linux (inotify fires on the inode directly)
  // Directory watches on Linux miss IN_MODIFY events for existing files
  for (const file of [STATE_FILE, EVENTS_FILE]) {
    try {
      fs.watch(file, { persistent: true }, () => scheduleBroadcast());
    } catch { /* file may not exist yet; fs.watchFile below covers that */ }
  }

  // fs.watchFile polls every 800 ms — backup for atomic renames / NFS / Docker
  fs.watchFile(STATE_FILE, { persistent: true, interval: 800 }, () => scheduleBroadcast());
  fs.watchFile(EVENTS_FILE, { persistent: true, interval: 800 }, () => scheduleBroadcast());

  // Hard fallback: push fresh state every 5 s regardless of watch events
  // Ensures the UI stays current even if inotify misses an event
  setInterval(broadcast, 5000);
}

// ── HTML ──────────────────────────────────────────────────────────────────

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Agentic Monitor</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{
  --bg:#0d1117;--surface:#161b22;--surface2:#1c2128;
  --border:#30363d;--text:#e6edf3;--muted:#7d8590;
  --green:#3fb950;--yellow:#d29922;--red:#f85149;
  --blue:#58a6ff;--purple:#bc8cff;--orange:#ffa657;
  --cyan:#79c0ff;--teal:#39d353;
}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,sans-serif;
  font-size:13px;height:100vh;display:flex;flex-direction:column;overflow:hidden}

/* header */
.hdr{background:var(--surface);border-bottom:1px solid var(--border);
  padding:11px 20px;display:flex;align-items:center;gap:10px;flex-shrink:0}
.hdr-title{font-size:15px;font-weight:700;letter-spacing:.5px}
.live{width:8px;height:8px;border-radius:50%;background:var(--green);
  animation:pulse 2s ease-in-out infinite;flex-shrink:0;transition:background .3s}
.live.disconnected{background:var(--red);animation:none}
@keyframes pulse{0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(63,185,80,.4)}
  50%{opacity:.5;box-shadow:0 0 0 4px rgba(63,185,80,0)}}
.hdr-time{margin-left:auto;color:var(--muted);font-family:monospace;font-size:12px}
.hdr-status{font-size:11px;color:var(--muted);font-family:monospace}
.hdr-status.err{color:var(--red)}

/* layout */
.main{display:flex;flex:1;overflow:hidden}

/* sidebar */
.sidebar{width:262px;flex-shrink:0;background:var(--surface);
  border-right:1px solid var(--border);overflow-y:auto;padding:12px 10px}
.sidebar::-webkit-scrollbar{width:4px}
.sidebar::-webkit-scrollbar-thumb{background:var(--border);border-radius:2px}
.sec-title{font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;
  color:var(--muted);margin:4px 4px 8px;display:flex;align-items:center;gap:6px}
.sec-title span{background:var(--border);border-radius:8px;padding:1px 7px;font-size:10px}

.agent-card{padding:8px 10px;border-radius:6px;margin-bottom:3px;
  border:1px solid transparent;transition:all .15s}
.agent-card:hover{background:rgba(255,255,255,.04)}
.agent-card.is-active{background:rgba(121,192,255,.08);
  border-color:rgba(121,192,255,.25)}
.agent-name{font-family:monospace;font-size:12px;font-weight:600;margin-bottom:3px}
.agent-meta{font-size:11px;color:var(--muted)}
.cat{display:inline-block;padding:1px 5px;border-radius:3px;
  font-size:10px;font-weight:700;margin-right:5px}
.cat-infra   {background:rgba(88,166,255,.15);color:#58a6ff}
.cat-backend {background:rgba(255,166,87,.15);color:#ffa657}
.cat-frontend{background:rgba(188,140,255,.15);color:#bc8cff}
.cat-devops  {background:rgba(57,211,83,.15);color:#39d353}
.cat-quality {background:rgba(63,185,80,.15);color:#3fb950}

/* content */
.content{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:14px}
.content::-webkit-scrollbar{width:4px}
.content::-webkit-scrollbar-thumb{background:var(--border);border-radius:2px}

/* stat cards */
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;flex-shrink:0}
.card{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:14px 16px}
.card-label{font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;
  color:var(--muted);margin-bottom:7px}
.card-val{font-family:monospace;font-size:14px;font-weight:600}
.val-agent{color:var(--cyan)}
.val-skill{color:var(--blue)}
.prog-row{display:flex;align-items:center;gap:8px;margin-top:4px}
.prog-bar{flex:1;height:5px;background:var(--border);border-radius:3px;overflow:hidden}
.prog-fill{height:100%;background:var(--green);border-radius:3px;transition:width .6s ease}
.prog-txt{font-family:monospace;font-size:13px;font-weight:600;white-space:nowrap}

/* panel */
.panel{background:var(--surface);border:1px solid var(--border);border-radius:8px;overflow:hidden}
.panel-hdr{padding:9px 14px;border-bottom:1px solid var(--border);
  font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted)}

/* table */
table{width:100%;border-collapse:collapse}
th{padding:7px 12px;text-align:left;font-size:10px;font-weight:700;color:var(--muted);
  border-bottom:1px solid var(--border);letter-spacing:.5px;text-transform:uppercase}
td{padding:8px 12px;border-bottom:1px solid rgba(48,54,61,.5)}
tr:last-child td{border-bottom:none}
tr.is-active td{background:rgba(210,153,34,.05)}
.tid{font-family:monospace;font-weight:700;color:var(--muted);font-size:12px}
.tdesc{max-width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tagent{font-family:monospace;font-size:11px;color:var(--cyan)}
.tdeps{font-size:11px;color:var(--muted)}

.badge{display:inline-flex;align-items:center;gap:4px;
  padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700}
.b-done    {background:rgba(63,185,80,.12);color:var(--green)}
.b-active  {background:rgba(210,153,34,.12);color:var(--yellow)}
.b-blocked {background:rgba(248,81,73,.12);color:var(--red)}
.b-deferred{background:rgba(125,133,144,.1);color:var(--muted)}
.b-pending {background:rgba(125,133,144,.1);color:var(--muted)}
@keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
.spin{display:inline-block;animation:spin 1.2s linear infinite}

/* events */
.ev-row{display:flex;align-items:center;gap:10px;padding:7px 14px;
  border-bottom:1px solid rgba(48,54,61,.35)}
.ev-row:last-child{border-bottom:none}
.ev-time{font-family:monospace;font-size:11px;color:var(--muted);flex-shrink:0;width:58px}
.ev-type{font-size:10px;font-weight:700;padding:2px 6px;border-radius:3px;
  flex-shrink:0;min-width:44px;text-align:center;letter-spacing:.3px}
.t-AGENT{background:rgba(121,192,255,.12);color:var(--cyan)}
.t-SKILL{background:rgba(88,166,255,.12);color:var(--blue)}
.t-BOARD{background:rgba(210,153,34,.12);color:var(--yellow)}
.ev-name{font-family:monospace;font-size:12px;overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap;color:var(--text)}

.empty{padding:22px 16px;color:var(--muted);text-align:center;font-style:italic}
#event-log{max-height:320px;overflow-y:auto}
#event-log::-webkit-scrollbar{width:4px}
#event-log::-webkit-scrollbar-thumb{background:var(--border);border-radius:2px}
</style>
</head>
<body>
<div class="hdr">
  <div class="live" id="live-dot"></div>
  <div class="hdr-title">AGENTIC MONITOR</div>
  <div class="hdr-status" id="hdr-status">connecting…</div>
  <div class="hdr-time" id="clock"></div>
</div>

<div class="main">
  <div class="sidebar">
    <div class="sec-title">Agents <span id="agent-count">16</span></div>
    <div id="agents-list"></div>
  </div>

  <div class="content">
    <div class="cards">
      <div class="card">
        <div class="card-label">Active Agent</div>
        <div class="card-val val-agent" id="c-agent">—</div>
      </div>
      <div class="card">
        <div class="card-label">Active Skill</div>
        <div class="card-val val-skill" id="c-skill">—</div>
      </div>
      <div class="card">
        <div class="card-label">Progress</div>
        <div class="prog-row">
          <div class="prog-bar"><div class="prog-fill" id="prog-fill" style="width:0%"></div></div>
          <div class="prog-txt" id="prog-txt">— / —</div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-hdr">Task Board</div>
      <table>
        <thead><tr>
          <th>ID</th><th>Task</th><th>Agent</th><th>Deps</th><th>Status</th>
        </tr></thead>
        <tbody id="task-body"></tbody>
      </table>
    </div>

    <div class="panel">
      <div class="panel-hdr">Event Log</div>
      <div id="event-log"></div>
    </div>
  </div>
</div>

<script>
const AGENTS = [
  {name:'context-mapper',      cat:'infra',    skills:['project-context']},
  {name:'orchestrator-agent',  cat:'infra',    skills:[]},
  {name:'pm-agent',            cat:'infra',    skills:[]},
  {name:'scaffold-agent',      cat:'infra',    skills:['scaffolding','ts-strict']},
  {name:'tooling-agent',       cat:'infra',    skills:['dev-tooling','ts-strict']},
  {name:'api-generator-agent', cat:'backend',  skills:['api-creation','ts-strict']},
  {name:'auth-agent',          cat:'backend',  skills:['auth-patterns','ts-strict']},
  {name:'db-agent',            cat:'backend',  skills:['db-schema','ts-strict']},
  {name:'ui-builder-agent',    cat:'frontend', skills:['ui-integration','ts-strict']},
  {name:'docker-agent',        cat:'devops',   skills:['docker-infra']},
  {name:'deploy-agent',        cat:'quality',  skills:['deployment']},
  {name:'docs-agent',          cat:'quality',  skills:['documentation']},
  {name:'logging-agent',       cat:'quality',  skills:['logging','monitoring','debugging']},
  {name:'security-agent',      cat:'quality',  skills:['security-scan','auth-patterns']},
  {name:'sonar-agent',         cat:'quality',  skills:['post-change-review','ts-strict']},
  {name:'test-agent',          cat:'quality',  skills:['testing','verification']},
];

const dot    = document.getElementById('live-dot');
const status = document.getElementById('hdr-status');

function setConnected(ok){
  dot.classList.toggle('disconnected', !ok);
  status.classList.toggle('err', !ok);
  status.textContent = ok ? 'live' : 'reconnecting…';
}

function badge(s){
  s=(s||'').toLowerCase().replace(/[_\s]+/g,'-');
  if(s==='done'||s==='completed') return '<span class="badge b-done">✓ done</span>';
  if(s.includes('progress'))      return '<span class="badge b-active"><span class="spin">⟳</span> active</span>';
  if(s==='blocked')               return '<span class="badge b-blocked">✗ blocked</span>';
  if(s==='deferred')              return '<span class="badge b-deferred">– deferred</span>';
  return '<span class="badge b-pending">· pending</span>';
}

function renderAgents(active){
  document.getElementById('agents-list').innerHTML = AGENTS.map(a=>\`
    <div class="agent-card \${a.name===active?'is-active':''}">
      <div class="agent-name">\${a.name}</div>
      <div class="agent-meta">
        <span class="cat cat-\${a.cat}">\${a.cat}</span>\${a.skills.length?a.skills.join(', '):'—'}
      </div>
    </div>\`).join('');
}

function renderTasks(tasks){
  const tb=document.getElementById('task-body');
  if(!tasks.length){tb.innerHTML='<tr><td colspan="5" class="empty">No tasks in STATE.md yet</td></tr>';return;}
  tb.innerHTML=tasks.map(t=>\`
    <tr class="\${t.status==='in-progress'?'is-active':''}">
      <td class="tid">\${t.id}</td>
      <td class="tdesc" title="\${t.task}">\${t.task}</td>
      <td class="tagent">\${t.agent}</td>
      <td class="tdeps">\${t.deps}</td>
      <td>\${badge(t.status)}</td>
    </tr>\`).join('');
}

function renderEvents(events){
  const el=document.getElementById('event-log');
  if(!events.length){el.innerHTML='<div class="empty">No events yet — start a build with /implement</div>';return;}
  el.innerHTML=events.slice(0,20).map(e=>\`
    <div class="ev-row">
      <span class="ev-time">\${e.ts}</span>
      <span class="ev-type t-\${e.type}">\${e.type}</span>
      <span class="ev-name">\${e.name}</span>
    </div>\`).join('');
}

function applyData(d){
  const ag=d.activeAgent||'—', sk=d.activeSkill||'—';
  document.getElementById('c-agent').textContent=ag;
  document.getElementById('c-skill').textContent=sk;
  const done=(d.tasks||[]).filter(t=>t.status==='done').length;
  const total=(d.tasks||[]).length;
  document.getElementById('prog-txt').textContent=total?\`\${done} / \${total}\`:'— / —';
  document.getElementById('prog-fill').style.width=total?\`\${(done/total*100).toFixed(1)}%\`:'0%';
  renderAgents(ag);
  renderTasks(d.tasks||[]);
  renderEvents(d.events||[]);
}

function tick(){
  const n=new Date();
  document.getElementById('clock').textContent=
    n.toLocaleTimeString('en-GB')+'  '+
    n.toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric'});
}

// ── SSE connection ─────────────────────────────────────────────────────────
// EventSource reconnects automatically on drop — no manual retry logic needed.

const es = new EventSource('/api/events');

es.onopen = () => setConnected(true);

es.onmessage = (e) => {
  try { applyData(JSON.parse(e.data)); } catch { /* ignore malformed frame */ }
};

es.onerror = () => setConnected(false);

// Seed the sidebar immediately (no data yet); clock ticks every second
renderAgents('');
tick();
setInterval(tick, 1000);
</script>
</body>
</html>`;

// ── HTTP server ───────────────────────────────────────────────────────────

const server = http.createServer((req, res) => {
  if (req.url === "/api/events") {
    // SSE endpoint — keep connection open, push on every file change
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no", // disable nginx proxy buffering
    });

    // Send current state immediately so the tab isn't blank on load
    res.write(`data: ${JSON.stringify(buildPayload())}\n\n`);

    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));

  } else {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(HTML);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  watchFiles();
  console.log("");
  console.log("  Agentic Monitor");
  console.log("  ───────────────────────────────");
  console.log(`  Open → http://localhost:${PORT}`);
  console.log("");
  console.log("  Pushes updates via SSE — no polling");
  console.log("  Watches STATE.md + .agentic/events.log");
  console.log("");
  console.log("  Ctrl+C to stop");
  console.log("");
});
