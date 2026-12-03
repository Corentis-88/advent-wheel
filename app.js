"use strict";

const byId = id => document.getElementById(id);
const wheel = byId("wheel");
const ctx = wheel.getContext("2d");
const face = document.createElement("canvas");
face.width = face.height = wheel.width;
const ink = face.getContext("2d");
const TAU = 2 * Math.PI;
const palette = [
  ["#953847", "#fff0cf"], ["#ecd6a4", "#263f39"],
  ["#23564d", "#fff0cf"], ["#c36655", "#fff9e6"],
  ["#538178", "#fff7dd"], ["#f4e4c3", "#69383a"]
];
const examples = ["Holly", "Comet", "Robin", "Dasher", "Ivy", "Rudolph", "Noel", "Dancer", "Star", "Blitzen", "Berry", "Prancer"];
const calendar = new Intl.DateTimeFormat("en-GB", {timeZone:"Europe/London", year:"numeric", month:"2-digit", day:"2-digit"});
const dateLabel = new Intl.DateTimeFormat("en-GB", {timeZone:"Europe/London", weekday:"long", day:"numeric", month:"long"});
const today = () => calendar.format(new Date()).split("/").reverse().join("-");
let form, storageKey, day, historyRows = [], rotation = 0, inMotion = false, locked = false;
let storageWorks = true;

function star(c, x, y, r, colour) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8, size = i % 2 ? r * .26 : r;
    const px = x + Math.cos(a) * size, py = y + Math.sin(a) * size;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fillStyle = colour; c.fill();
}

function circle(c, radius, colour) {
  c.beginPath(); c.arc(0, 0, radius, 0, TAU); c.fillStyle = colour; c.fill();
}

function makeFace(ids) {
  ink.setTransform(2, 0, 0, 2, 600, 600);
  ink.clearRect(-300, -300, 600, 600);
  const n = ids.length;
  if (!n) return;
  const arc = TAU / n;
  ids.forEach((id, i) => {
    let colour = palette[i % palette.length];
    if (n > 1 && i === n - 1 && i % palette.length === 0) colour = palette[2];
    const mid = i * arc - Math.PI / 2;
    ink.beginPath(); ink.moveTo(0, 0); ink.arc(0, 0, 267, mid-arc/2, mid+arc/2); ink.closePath();
    ink.fillStyle = colour[0]; ink.fill();
    ink.strokeStyle = "#cbab76"; ink.lineWidth = 1.1; ink.stroke();
    ink.save(); ink.rotate(mid);
    star(ink, 251, 0, 4.1, colour[1]);
    const flip = Math.cos(mid) < -.001;
    ink.translate(229, 0);
    if (flip) ink.rotate(Math.PI);
    ink.font = "600 " + Math.min(24, 280 / Math.max(11, n) + 8) + "px Georgia, serif";
    ink.fillStyle = colour[1]; ink.textAlign = flip ? "left" : "right"; ink.textBaseline = "middle";
    ink.fillText(form.names[id], 0, 0, 172);
    ink.restore();
  });
}

function paint(angle) {
  ctx.setTransform(2, 0, 0, 2, 600, 600);
  ctx.clearRect(-300, -300, 600, 600);
  const brass = ctx.createLinearGradient(-190,-260,160,260);
  brass.addColorStop(0,"#f7dfa4"); brass.addColorStop(.28,"#a77b41");
  brass.addColorStop(.52,"#edd09c"); brass.addColorStop(1,"#8a693c");
  circle(ctx,298,brass); circle(ctx,294,"#284a47"); circle(ctx,291,"#d4ad72"); circle(ctx,288,"#224944");
  for (let i=0; i<60; i++) {
    const a = i * TAU / 60;
    ctx.save(); ctx.translate(280 * Math.cos(a), 280 * Math.sin(a));
    if (i % 5 === 0) star(ctx,0,0,5.2,"#ffe4a1"); else circle(ctx,1.85,"#e8c58a");
    ctx.restore();
  }
  circle(ctx,272,brass); circle(ctx,268,"#f9e3b3");
  ctx.save(); ctx.rotate(angle); ctx.drawImage(face,-300,-300,600,600); ctx.restore();
}

function randomIndex(count) {
  const limit = 0x100000000 - 0x100000000 % count;
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= limit);
  return value[0] % count;
}

function decode(s) {
  return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")), char => char.charCodeAt(0));
}

async function loadForm() {
  if (!location.hash) return {label:"Festive demo", names:examples, demo:true};
  const key = new URLSearchParams(location.hash.slice(1)).get("k");
  if (!key || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw Error("Invalid form link");
  const response = await fetch("form.json");
  if (!response.ok) throw Error("Form unavailable");
  const file = await response.json();
  const secret = await crypto.subtle.importKey("raw",decode(key),"AES-GCM",false,["decrypt"]);
  const clear = await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(file.iv)},secret,decode(file.data));
  const data = JSON.parse(new TextDecoder().decode(clear));
  if (!Array.isArray(data.names) || !data.names.length || data.names.some(name => typeof name !== "string" || !name.trim())) throw Error("Invalid form");
  return {label:data.form, names:data.names, demo:false};
}

function warn(message) { byId("warning").textContent = message; byId("warning").hidden = false; }
function readHistory() {
  if (!storageWorks) return;
  try {
    const raw = localStorage.getItem(storageKey);
    const rows = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(rows) || rows.some(r => !r || !Number.isInteger(r.id) || r.id<0 || r.id>=form.names.length || !/^\d{4}-\d{2}-\d{2}$/.test(r.date))) throw Error("history");
    historyRows = rows;
  } catch {
    storageWorks = false;
    warn("This browser can only keep the draw history in this tab. Leave it open to keep your place.");
  }
}
function saveHistory(rows) {
  historyRows = rows;
  if (!storageWorks) return;
  try { localStorage.setItem(storageKey,JSON.stringify(rows)); }
  catch { storageWorks = false; warn("This browser can only keep the draw history in this tab. Leave it open to keep your place."); }
}
function sync() {
  const current = today();
  const key = "advent-wheel-v1/" + (form.demo ? "demo" : form.label) + "/" + current.slice(0,4);
  if (storageKey !== key) historyRows = [];
  day = current; storageKey = key;
  readHistory();
  byId("day").dateTime = day;
  byId("day").textContent = dateLabel.format(new Date());
}
function pool(rows) {
  const taken = new Set(rows.map(row => row.id));
  return form.names.map((_,i) => i).filter(i => !taken.has(i));
}
const selectedToday = () => historyRows.find(row => row.date === day);
function setDrawTitle() {
  const title = byId("title");
  const em = document.createElement("em"); em.textContent = "Wheel";
  title.className = ""; title.replaceChildren("The Advent",document.createElement("br"),em);
}
function show(idsOverride) {
  const current = selectedToday(), remaining = pool(historyRows);
  const ids = idsOverride || (current ? pool(historyRows.filter(row => row !== current)) : remaining);
  const shown = ids.length ? ids : form.names.map((_,i)=>i);
  makeFace(shown);
  rotation = current ? -shown.indexOf(current.id) * TAU / shown.length : 0;
  paint(rotation);
  wheel.setAttribute("aria-label", current ? "Wheel pointing to " + form.names[current.id] : "Wheel with " + ids.length + " names");
  byId("history").disabled = false;
  byId("spin").disabled = !current && remaining.length === 0;
  if (current) {
    byId("title").textContent = form.names[current.id]; byId("title").className = "winner";
    byId("lead").textContent = "It’s your turn to open today’s advent calendar!";
    byId("spinLabel").textContent = "View draw history";
    byId("spin").querySelector("use").setAttribute("href","#i-history");
  } else {
    setDrawTitle();
    byId("lead").textContent = remaining.length ? "Who’s opening the advent calendar this morning?" : "Everyone has had a turn opening the advent calendar.";
    byId("spinLabel").textContent = remaining.length ? "Spin the wheel" : "All names drawn";
    byId("spin").querySelector("use").setAttribute("href","#i-spin");
  }
  byId("count").textContent = remaining.length + (remaining.length === 1 ? " name" : " names") + " left in the draw";
}

function dialog(title) {
  byId("dialogTitle").textContent = title;
  const d = byId("details"); d.setAttribute("aria-labelledby","dialogTitle");
  byId("dialogContent").replaceChildren();
  if (!d.open) d.showModal();
  return byId("dialogContent");
}
function addText(parent, message) { const p = document.createElement("p"); p.textContent=message; parent.append(p); }
function addButton(parent,label,style,onClick) {
  const b=document.createElement("button"); b.textContent=label; b.className=style;
  b.addEventListener("click",onClick); parent.append(b); return b;
}
function showHistory() {
  if (inMotion) return;
  sync(); show();
  const box = dialog("Draw history");
  if (!historyRows.length) { addText(box,"Your first calendar opener will appear here after you spin."); return; }
  const list=document.createElement("ol");
  for (const row of [...historyRows].reverse()) {
    const li=document.createElement("li"), date=document.createElement("time"), name=document.createElement("strong");
    date.dateTime=row.date; date.textContent=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short"}).format(new Date(row.date+"T12:00:00Z"));
    name.textContent=form.names[row.id]; li.append(date,name); list.append(li);
  }
  box.append(list);
  if (selectedToday() && pool(historyRows).length) {
    const buttons=document.createElement("div"); buttons.className="dialog-buttons"; box.append(buttons);
    addButton(buttons,"Redraw today’s name","tool",confirmRedraw);
  }
}
function confirmRedraw() {
  const prev = selectedToday();
  if (!prev) return showHistory();
  const box=dialog("Draw another name?");
  addText(box,form.names[prev.id]+" will go back into the draw for another morning.");
  const buttons=document.createElement("div"); buttons.className="dialog-buttons"; box.append(buttons);
  addButton(buttons,"Keep this draw","tool",()=>byId("details").close());
  addButton(buttons,"Redraw","primary",()=>{byId("details").close(); startDraw(prev);});
}

async function startDraw(replace) {
  if (locked || inMotion) return;
  locked = true;
  let chosen, ids;
  function choose() {
    sync();
    const existing = selectedToday();
    if (replace ? !existing || existing.date !== replace.date || existing.id !== replace.id : existing) return;
    ids = pool(historyRows);
    if (!ids.length) return;
    chosen = ids[randomIndex(ids.length)];
    saveHistory([...historyRows.filter(r => r !== existing),{date:day,id:chosen}]);
  }
  try {
    if (navigator.locks) await navigator.locks.request("advent-draw/"+form.label,choose); else choose();
    if (chosen === undefined) { show(); return; }
    inMotion = true; byId("history").disabled=true; byId("spin").disabled=true;
    setDrawTitle(); byId("lead").textContent="Who’s opening the advent calendar this morning?";
    byId("spinLabel").textContent="Spinning…"; byId("spin").querySelector("use").setAttribute("href","#i-spin");
    byId("count").textContent=""; makeFace(ids);
    const target = (TAU - ids.indexOf(chosen) * TAU / ids.length) % TAU;
    const finish = TAU * 5 + target;
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 3900;
    const start = performance.now();
    await new Promise(resolve => {
      function frame(now) {
        const progress=duration ? Math.min(1,(now-start)/duration) : 1;
        paint(finish*(1-Math.pow(1-progress,3.5)));
        if (progress<1) requestAnimationFrame(frame); else resolve();
      }
      requestAnimationFrame(frame);
    });
    sync(); show(selectedToday()?.id === chosen ? ids : undefined);
  } finally { inMotion=false; locked=false; }
}

function refresh() {
  if (!form || locked || inMotion) return;
  sync(); show();
  if (byId("details").open) showHistory();
}
byId("spin").addEventListener("click",()=>{
  if (locked || inMotion) return;
  sync(); if (selectedToday()) showHistory(); else startDraw();
});
byId("history").addEventListener("click",showHistory);
byId("close").addEventListener("click",()=>byId("details").close());
byId("details").addEventListener("click",e=>{ if(e.target===byId("details") && e.offsetX>=0 && e.offsetY>=0) {
  const r=byId("details").getBoundingClientRect();
  if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) byId("details").close();
}});
const full = byId("fullscreen");
full.hidden = !document.fullscreenEnabled;
full.addEventListener("click",async()=>{
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
  catch { warn("Full screen is unavailable in this browser window."); }
});
document.addEventListener("fullscreenchange",()=>{
  const label=document.fullscreenElement ? "Exit full screen" : "Enter full screen"; full.title=label; full.setAttribute("aria-label",label);
});
window.addEventListener("storage",e=>{if (e.key===storageKey || e.key===null) refresh();});
document.addEventListener("visibilitychange",()=>{if (!document.hidden) refresh();});
window.addEventListener("hashchange",()=>location.reload());
setInterval(()=>{ if (day && today()!==day) refresh(); },15000);

(async()=>{
  try {
    form=await loadForm(); byId("formLabel").textContent=form.label;
    if (form.demo) {
      byId("hint").hidden=false; byId("hint").textContent="Open the form link in your email to draw a pupil’s name.";
    }
    sync(); show();
  } catch {
    paint(0); byId("formLabel").textContent="Year 11";
    byId("lead").textContent="Open the full form link from your email, then refresh to load the names.";
    byId("spinLabel").textContent="Form unavailable";
  }
})();
