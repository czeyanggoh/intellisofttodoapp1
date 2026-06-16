/* ============================================================
   To Do — a Microsoft To Do-style task manager
   State persisted in localStorage. No build step required.
   ============================================================ */

const STORAGE_KEY = "todo.webapp.v1";

/* ---------- State ---------- */
let state = loadState();
let currentView = "myday";      // smart-list id or "list:<id>"
let selectedTaskId = null;       // task open in detail pane
let searchQuery = "";

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* fall through to seed */ }
  return seedState();
}

function seedState() {
  return {
    nextId: 4,
    lists: [
      { id: "tasks", name: "Tasks", emoji: "🏠", builtin: true },
    ],
    tasks: [
      { id: 1, title: "Send Q2 report to finance", listId: "tasks", done: false,
        important: true, myDay: true, due: "2026-06-18", note: "", steps: [],
        created: "2026-06-15T12:44:06" },
      { id: 2, title: "Book dentist", listId: "tasks", done: false,
        important: false, myDay: false, due: null, note: "", steps: [],
        created: "2026-06-15T12:44:06" },
      { id: 3, title: "Buy groceries", listId: "tasks", done: false,
        important: false, myDay: true, due: null, note: "",
        steps: [{ text: "Milk", done: false }, { text: "Bread", done: true }],
        created: "2026-06-15T12:44:06" },
    ],
  };
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---------- Smart lists ---------- */
const SMART_LISTS = [
  { id: "myday",     name: "My Day",    icon: "☀️", theme: true },
  { id: "important", name: "Important", icon: "⭐" },
  { id: "planned",   name: "Planned",   icon: "📅" },
  { id: "tasks",     name: "Tasks",     icon: "📋" },
];

/* ---------- Helpers ---------- */
const $ = (sel) => document.querySelector(sel);
const todayStr = () => new Date().toISOString().slice(0, 10);

function genId() { return state.nextId++; }

function tasksForView(view) {
  let list = state.tasks.slice();
  if (view === "myday")          list = list.filter(t => t.myDay);
  else if (view === "important") list = list.filter(t => t.important);
  else if (view === "planned")   list = list.filter(t => t.due);
  else if (view === "tasks")     list = list.filter(t => t.listId === "tasks");
  else if (view.startsWith("list:")) {
    const id = view.slice(5);
    list = list.filter(t => t.listId === id);
  }
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    list = list.filter(t => t.title.toLowerCase().includes(q) ||
                            (t.note || "").toLowerCase().includes(q));
  }
  return list;
}

function viewMeta(view) {
  const smart = SMART_LISTS.find(s => s.id === view);
  if (smart) return { name: smart.name, theme: !!smart.theme, isSmart: true, icon: smart.icon };
  if (view.startsWith("list:")) {
    const l = state.lists.find(x => x.id === view.slice(5));
    return { name: l ? l.name : "List", theme: false, isSmart: false, listId: l && l.id };
  }
  return { name: "Tasks", theme: false };
}

function formatDue(due) {
  if (!due) return null;
  const d = new Date(due + "T00:00:00");
  const today = new Date(todayStr() + "T00:00:00");
  const diff = Math.round((d - today) / 86400000);
  const opts = { weekday: "short", month: "short", day: "numeric" };
  let label = d.toLocaleDateString(undefined, opts);
  if (diff === 0) label = "Today";
  else if (diff === 1) label = "Tomorrow";
  else if (diff === -1) label = "Yesterday";
  return { label, overdue: diff < 0 };
}

/* ============================================================
   Rendering
   ============================================================ */
function render() {
  renderSidebar();
  renderHeader();
  renderTasks();
  renderDetail();
  save();
}

function renderSidebar() {
  // smart lists
  const smartEl = $("#smartLists");
  smartEl.innerHTML = "";
  SMART_LISTS.forEach(s => {
    const count = openCountForView(s.id);
    smartEl.appendChild(navItem(s.id, s.icon, s.name, count));
  });

  // custom lists (exclude builtin "tasks" which lives in smart lists)
  const customEl = $("#customLists");
  customEl.innerHTML = "";
  state.lists.filter(l => !l.builtin).forEach(l => {
    const view = "list:" + l.id;
    const count = openCountForView(view);
    const item = navItem(view, l.emoji || "📄", l.name, count);
    // delete button on hover
    const del = document.createElement("button");
    del.className = "star-btn";
    del.textContent = "🗑";
    del.title = "Delete list";
    del.style.fontSize = "13px";
    del.onclick = (e) => { e.stopPropagation(); deleteList(l.id); };
    item.appendChild(del);
    customEl.appendChild(item);
  });
}

function navItem(view, icon, name, count) {
  const el = document.createElement("div");
  el.className = "nav-item" + (currentView === view ? " active" : "");
  el.innerHTML = `<span class="ni-icon">${icon}</span><span class="ni-label"></span>` +
                 (count ? `<span class="ni-count">${count}</span>` : "");
  el.querySelector(".ni-label").textContent = name;
  el.onclick = () => { currentView = view; selectedTaskId = null; render(); };
  return el;
}

function openCountForView(view) {
  return tasksForViewAll(view).filter(t => !t.done).length;
}
function tasksForViewAll(view) {
  // like tasksForView but ignores search
  const saved = searchQuery; searchQuery = "";
  const r = tasksForView(view);
  searchQuery = saved;
  return r;
}

function renderHeader() {
  const meta = viewMeta(currentView);
  $("#listTitle").textContent = meta.name;
  const content = $("#content");
  content.classList.toggle("theme-myday", !!meta.theme);
  const dateEl = $("#listDate");
  if (currentView === "myday") {
    dateEl.textContent = new Date().toLocaleDateString(undefined,
      { weekday: "long", month: "long", day: "numeric" });
    dateEl.hidden = false;
  } else {
    dateEl.textContent = "";
  }
}

function renderTasks() {
  const all = tasksForView(currentView);
  const open = all.filter(t => !t.done);
  const done = all.filter(t => t.done);

  const listEl = $("#taskList");
  listEl.innerHTML = "";
  open.forEach(t => listEl.appendChild(taskRow(t)));

  // completed section
  const compSection = $("#completedSection");
  const compList = $("#completedList");
  compList.innerHTML = "";
  if (done.length) {
    done.forEach(t => compList.appendChild(taskRow(t)));
    $("#completedCount").textContent = done.length;
    compSection.hidden = false;
  } else {
    compSection.hidden = true;
  }

  $("#emptyState").hidden = all.length !== 0;
}

function taskRow(t) {
  const li = document.createElement("li");
  li.className = "task-item" + (t.done ? " done" : "") +
                 (t.id === selectedTaskId ? " selected" : "");

  const check = document.createElement("button");
  check.className = "circle-check" + (t.done ? " checked" : "");
  check.title = t.done ? "Mark not complete" : "Mark complete";
  check.onclick = (e) => { e.stopPropagation(); toggleDone(t.id); };

  const body = document.createElement("div");
  body.className = "task-body";
  const title = document.createElement("span");
  title.className = "task-title";
  title.textContent = t.title;
  body.appendChild(title);

  const meta = buildMetaLine(t);
  if (meta) body.appendChild(meta);

  const star = document.createElement("button");
  star.className = "star-btn" + (t.important ? " starred" : "");
  star.textContent = t.important ? "★" : "☆";
  star.title = "Mark as important";
  star.onclick = (e) => { e.stopPropagation(); toggleImportant(t.id); };

  li.append(check, body, star);
  li.onclick = () => { selectedTaskId = t.id; render(); };
  return li;
}

function buildMetaLine(t) {
  const parts = [];
  const listName = listLabelFor(t);
  if (listName && currentView !== "tasks" && !currentView.startsWith("list:"))
    parts.push(`<span>📋 ${escapeHtml(listName)}</span>`);
  if (t.myDay && currentView !== "myday")
    parts.push(`<span class="meta-myday">☀️ My Day</span>`);
  const due = formatDue(t.due);
  if (due)
    parts.push(`<span class="${due.overdue && !t.done ? "meta-overdue" : ""}">📅 ${due.label}</span>`);
  const stepsDone = (t.steps || []).filter(s => s.done).length;
  if ((t.steps || []).length)
    parts.push(`<span>${stepsDone}/${t.steps.length} steps</span>`);
  if (t.note) parts.push(`<span>📝 Note</span>`);
  if (!parts.length) return null;
  const div = document.createElement("div");
  div.className = "task-meta";
  div.innerHTML = parts.join("");
  return div;
}

function listLabelFor(t) {
  const l = state.lists.find(x => x.id === t.listId);
  return l ? l.name : null;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]));
}

/* ---------- Detail pane ---------- */
function renderDetail() {
  const pane = $("#detailPane");
  const t = state.tasks.find(x => x.id === selectedTaskId);
  if (!t) { pane.hidden = true; return; }
  pane.hidden = false;

  $("#detailTitle").value = t.title;
  $("#detailCheck").className = "circle-check" + (t.done ? " checked" : "");
  $(".detail-task-head").classList.toggle("done", t.done);
  $("#detailStar").textContent = t.important ? "★" : "☆";
  $("#detailStar").classList.toggle("starred", t.important);

  // steps
  const stepsEl = $("#detailSteps");
  stepsEl.innerHTML = "";
  (t.steps || []).forEach((s, i) => stepsEl.appendChild(stepRow(t, s, i)));

  // my day action
  const myDayBtn = $("#myDayAction");
  myDayBtn.classList.toggle("active", t.myDay);
  myDayBtn.innerHTML = t.myDay
    ? `<span class="da-icon">☀️</span> Added to My Day <span style="margin-left:auto">✕</span>`
    : `<span class="da-icon">☀️</span> Add to My Day`;

  // due
  $("#detailDue").value = t.due || "";
  $("#clearDue").hidden = !t.due;

  // note
  $("#detailNote").value = t.note || "";

  // created
  const c = new Date(t.created);
  $("#createdText").textContent = "Created " + c.toLocaleDateString(undefined,
    { month: "short", day: "numeric" });
}

function stepRow(t, s, i) {
  const div = document.createElement("div");
  div.className = "step-item" + (s.done ? " done" : "");
  const check = document.createElement("button");
  check.className = "step-check" + (s.done ? " checked" : "");
  check.onclick = () => { s.done = !s.done; render(); };
  const input = document.createElement("input");
  input.value = s.text;
  input.onchange = () => { s.text = input.value; save(); };
  const del = document.createElement("button");
  del.className = "step-del"; del.textContent = "✕";
  del.onclick = () => { t.steps.splice(i, 1); render(); };
  div.append(check, input, del);
  return div;
}

/* ============================================================
   Mutations
   ============================================================ */
function addTask(title) {
  title = title.trim();
  if (!title) return;
  const meta = viewMeta(currentView);
  const task = {
    id: genId(), title,
    listId: meta.listId || "tasks",
    done: false,
    important: currentView === "important",
    myDay: currentView === "myday",
    due: currentView === "planned" ? todayStr() : null,
    note: "", steps: [],
    created: new Date().toISOString(),
  };
  state.tasks.unshift(task);
  render();
}

function toggleDone(id) {
  const t = state.tasks.find(x => x.id === id);
  if (t) { t.done = !t.done; render(); }
}
function toggleImportant(id) {
  const t = state.tasks.find(x => x.id === id);
  if (t) { t.important = !t.important; render(); }
}
function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  if (selectedTaskId === id) selectedTaskId = null;
  render();
}

function addList(name) {
  name = name.trim();
  if (!name) return;
  const id = "l" + genId();
  state.lists.push({ id, name, emoji: "📄" });
  currentView = "list:" + id;
  render();
}
function deleteList(id) {
  if (!confirm("Delete this list and its tasks?")) return;
  state.lists = state.lists.filter(l => l.id !== id);
  state.tasks = state.tasks.filter(t => t.listId !== id);
  if (currentView === "list:" + id) currentView = "myday";
  render();
}

/* ============================================================
   Wiring up events
   ============================================================ */
function init() {
  // add task
  const newTask = $("#newTaskInput");
  newTask.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { addTask(newTask.value); newTask.value = ""; }
  });

  // search
  $("#searchInput").addEventListener("input", (e) => {
    searchQuery = e.target.value; renderTasks();
  });

  // add list
  $("#addListBtn").onclick = () => {
    const name = prompt("List name:");
    if (name) addList(name);
  };

  // sidebar toggle
  $("#menuToggle").onclick = () => $("#sidebar").classList.toggle("collapsed");

  // completed toggle
  $("#completedToggle").onclick = () => {
    $("#completedList").hidden = !$("#completedList").hidden;
    $("#completedToggle").classList.toggle("collapsed");
  };

  // sort (by due date then title)
  $("#sortBtn").onclick = () => {
    state.tasks.sort((a, b) => {
      if (!!a.due !== !!b.due) return a.due ? -1 : 1;
      if (a.due && b.due && a.due !== b.due) return a.due < b.due ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
    render();
  };

  // detail pane events
  $("#detailTitle").addEventListener("change", (e) => {
    const t = currentTask(); if (t) { t.title = e.target.value; render(); }
  });
  $("#detailCheck").onclick = () => { const t = currentTask(); if (t) toggleDone(t.id); };
  $("#detailStar").onclick = () => { const t = currentTask(); if (t) toggleImportant(t.id); };
  $("#myDayAction").onclick = () => {
    const t = currentTask(); if (t) { t.myDay = !t.myDay; render(); }
  };
  $("#detailDue").addEventListener("change", (e) => {
    const t = currentTask(); if (t) { t.due = e.target.value || null; render(); }
  });
  $("#clearDue").onclick = () => { const t = currentTask(); if (t) { t.due = null; render(); } };
  $("#detailNote").addEventListener("input", (e) => {
    const t = currentTask(); if (t) { t.note = e.target.value; save(); }
  });
  $("#deleteTask").onclick = () => { const t = currentTask(); if (t) deleteTask(t.id); };
  $("#closeDetail").onclick = () => { selectedTaskId = null; render(); };

  // add step
  const newStep = $("#newStepInput");
  newStep.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const t = currentTask();
      if (t && newStep.value.trim()) {
        (t.steps = t.steps || []).push({ text: newStep.value.trim(), done: false });
        newStep.value = ""; render();
      }
    }
  });

  render();
}

function currentTask() { return state.tasks.find(x => x.id === selectedTaskId); }

document.addEventListener("DOMContentLoaded", init);
