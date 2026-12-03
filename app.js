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
let forms = [];
const tabHistory = new Map();
const chooseGroup = byId("group");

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

async function loadForms() {
  if (!location.hash) return [{label:"Festive demo", names:examples, demo:true}];
  const key = new URLSearchParams(location.hash.slice(1)).get("k");
  if (!key || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw Error("Invalid form link");
  const response = await fetch("form.json?v=2");
  if (!response.ok) throw Error("Form unavailable");
  const file = await response.json();
  const secret = await crypto.subtle.importKey("raw",decode(key),"AES-GCM",false,["decrypt"]);
  const clear = await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(file.iv)},secret,decode(file.data));
  const data = JSON.parse(new TextDecoder().decode(clear));
  const groups = [{label:data.form, names:data.names}, ...(data.lessons || [])];
  return groups.map((group,index) => {
    if (!group.label || !Array.isArray(group.names) || !group.names.length || group.names.some(name => typeof name !== "string" || !name.trim())) throw Error("Invalid roster");
    const totals = new Map(), seen = new Map();
    for (const name of group.names) totals.set(name,(totals.get(name) || 0) + 1);
    const names = group.names.map(name => {
      if (totals.get(name) === 1) return name;
      const ordinal = (seen.get(name) || 0) + 1;
      seen.set(name,ordinal);
      return name + " (" + ordinal + ")";
    });
    return {label:group.label, names, lesson:index > 0};
  });
}

function warn(message) { byId("warning").textContent = message; byId("warning").hidden = false; }
function readHistory() {
  if (!storageWorks) return;
  try {
    const raw = localStorage.getItem(storageKey);
    const rows = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(rows) || rows.some(r => !r || !Number.isInteger(r.id) || r.id<0 || r.id>=form.names.length || !/^\d{4}-\d{2}-\d{2}$/.test(r.date))) throw Error("history");
    historyRows = rows;
    tabHistory.set(storageKey,rows);
  } catch {
    storageWorks = false;
    warn("This browser can only keep the draw history in this tab. Leave it open to keep your place.");
  }
}
function saveHistory(rows) {
  historyRows = rows;
  tabHistory.set(storageKey,rows);
  if (!storageWorks) return;
  try { localStorage.setItem(storageKey,JSON.stringify(rows)); }
  catch { storageWorks = false; warn("This browser can only keep the draw history in this tab. Leave it open to keep your place."); }
}
function sync() {
  const current = today();
  const key = "advent-wheel-v1/" + (form.demo ? "demo" : form.label) + "/" + current.slice(0,4);
  if (storageKey !== key) historyRows = tabHistory.get(key) || [];
  day = current; storageKey = key;
  readHistory();
  byId("day").dateTime = day;
  byId("day").textContent = dateLabel.format(new Date());
}
function pool(rows) {
  const taken = new Set(rows.map(row => row.id));
  return form.names.map((_,i) => i).filter(i => !taken.has(i));
}
const selectedToday = () => historyRows.at(-1)?.date === day ? historyRows.at(-1) : null;
const drawQuestion = () => form.lesson ? "Who’s opening the advent calendar this lesson?" : "Who’s opening the advent calendar this morning?";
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
  byId("spin").disabled = false;
  if (current) {
    byId("title").textContent = form.names[current.id]; byId("title").className = "winner";
    byId("lead").textContent = "It’s your turn to open today’s advent calendar!";
  } else {
    setDrawTitle();
    byId("lead").textContent = remaining.length ? drawQuestion() : "Everyone has had a turn opening the advent calendar.";
  }
  byId("spinLabel").textContent = remaining.length ? "Spin the wheel" : "Spin a new round";
  byId("count").textContent = remaining.length + (remaining.length === 1 ? " name" : " names") + " left in the draw";
}

async function startDraw() {
  if (locked || inMotion) return;
  locked = true;
  chooseGroup.disabled = true;
  let chosen, ids;
  function choose() {
    sync();
    const available = pool(historyRows);
    const rows = available.length ? historyRows : [];
    ids = available.length ? available : pool(rows);
    chosen = ids[randomIndex(ids.length)];
    saveHistory([...rows, {date:day, id:chosen}]);
  }
  try {
    if (navigator.locks) await navigator.locks.request("advent-draw/"+form.label,choose); else choose();
    inMotion = true; byId("spin").disabled=true;
    setDrawTitle(); byId("lead").textContent=drawQuestion();
    byId("spinLabel").textContent="Spinning…"; byId("spin").querySelector("use").setAttribute("href","#i-spin");
    byId("count").textContent=""; makeFace(ids);
    const target = (TAU - ids.indexOf(chosen) * TAU / ids.length) % TAU;
    paint(rotation);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const extra = ((target - rotation) % TAU + TAU) % TAU;
      const travel = (12 + randomIndex(5)) * TAU + extra;
      const turn = fraction => "rotate(" + travel * fraction + "rad)";
      // Match speeds where the initial push meets the fast run and the final coast.
      const animation = wheel.animate([
        {transform:turn(0),    offset:0,    easing:"cubic-bezier(.3333,0,.6667,.3333)"},
        {transform:turn(.10),  offset:.10,  easing:"linear"},
        {transform:turn(.54),  offset:.32,  easing:"cubic-bezier(.25,.73913,.65,1)"},
        {transform:turn(1),    offset:1}
      ], {duration:8800 + randomIndex(1001), fill:"forwards"});
      await animation.finished;
      animation.cancel();
    }
    sync(); show(selectedToday()?.id === chosen ? ids : undefined);
  } finally { inMotion=false; locked=false; chooseGroup.disabled=false; }
}

function refresh() {
  if (!form || locked || inMotion) return;
  sync(); show();
}
byId("spin").addEventListener("click",startDraw);
chooseGroup.addEventListener("change",()=>{
  form = forms[chooseGroup.selectedIndex];
  sync(); show();
});
window.addEventListener("storage",e=>{if (e.key===storageKey || e.key===null) refresh();});
document.addEventListener("visibilitychange",()=>{if (!document.hidden) refresh();});
window.addEventListener("hashchange",()=>location.reload());
setInterval(()=>{ if (day && today()!==day) refresh(); },15000);

(async()=>{
  try {
    forms=await loadForms();
    form=forms[0]; byId("formLabel").textContent=form.label;
    if (forms.length > 1) {
      for (const group of forms) chooseGroup.add(new Option(group.label,group.label));
      byId("formLabel").hidden=true; byId("chooser").hidden=false;
    }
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
