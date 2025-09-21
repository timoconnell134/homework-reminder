import React, { useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  Clock,
  Download,
  Edit,
  Filter,
  ListChecks,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";

/*
  Homework Reminder — Single-File React App
  ------------------------------------------------------
  Features
  - Add assignments with course, title, due date/time, notes, priority, and reminder timing
  - Browser notifications & in-app countdowns (while tab is open)
  - Overdue & upcoming views, quick complete, edit, delete
  - LocalStorage persistence
  - Export .ics calendar files (per assignment or all)
  - Import/Export JSON for backups
*/

const uid = () => Math.random().toString(36).slice(2, 10);
const nowIsoLocal = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16); // yyyy-MM-ddTHH:mm
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const plural = (n, s) => `${n} ${s}${n === 1 ? "" : "s"}`;
const PRIORITY = ["Low", "Normal", "High"];

function minsUntil(dueISO) {
  const ms = new Date(dueISO).getTime() - Date.now();
  return Math.floor(ms / 60000);
}
function formatDue(dueISO) {
  const d = new Date(dueISO);
  return d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}
function saveLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}
function loadLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

// Types (JSDoc):
/** @typedef {{id:string, course:string, title:string, due:string, notes?:string, priority:"Low"|"Normal"|"High", remindMins:number, done:boolean, createdAt:string}} Assignment */

export default function App() {
  /** @type {[Assignment[], Function]} */
  const [assignments, setAssignments] = useState(
    loadLocal("hw.assignments", [
      {
        id: uid(),
        course: "CS 2150",
        title: "Project 3 Milestone",
        due: new Date(Date.now() + 36 * 3600 * 1000).toISOString(),
        notes: "Write interface spec + unit tests",
        priority: "High",
        remindMins: 30,
        done: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: uid(),
        course: "HIST 102",
        title: "Reading Response #4",
        due: new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString(),
        notes: "500 words on industrialization",
        priority: "Normal",
        remindMins: 60,
        done: false,
        createdAt: new Date().toISOString(),
      },
    ])
  );
  const [query, setQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState("All");
  /** @type {["upcoming"|"all"|"overdue", Function]} */
  const [view, setView] = useState("upcoming");
  const [notifAllowed, setNotifAllowed] = useState(
    typeof Notification !== "undefined" && Notification.permission === "granted"
  );
  // App-level on/off toggle for reminders (persists)
  const [notifyEnabled, setNotifyEnabled] = useState(
    loadLocal("hw.notifyEnabled", true)
  );

  useEffect(() => saveLocal("hw.assignments", assignments), [assignments]);
  useEffect(() => saveLocal("hw.notifyEnabled", notifyEnabled), [notifyEnabled]);

  // schedule simple timers for reminders while tab is open
  useEffect(() => {
    const timers = [];
    if (!notifAllowed || !notifyEnabled || typeof Notification === "undefined")
      return;
    for (const a of assignments) {
      if (a.done) continue;
      const when =
        new Date(a.due).getTime() - a.remindMins * 60000 - Date.now();
      if (when > 500) {
        const t = setTimeout(() => {
          new Notification("Homework Reminder", {
            body: `${a.course}: ${a.title} in ${a.remindMins} min`,
          });
        }, when);
        timers.push(t);
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [assignments, notifAllowed, notifyEnabled]);

  const courses = useMemo(
    () => ["All", ...Array.from(new Set(assignments.map((a) => a.course)))],
    [assignments]
  );

  const filtered = useMemo(() => {
    const lower = query.trim().toLowerCase();
    let list = assignments.filter(
      (a) =>
        (courseFilter === "All" || a.course === courseFilter) &&
        (!lower ||
          `${a.course} ${a.title} ${a.notes || ""}`
            .toLowerCase()
            .includes(lower))
    );
    const byDue = (a, b) =>
      new Date(a.due).getTime() - new Date(b.due).getTime();
    if (view === "upcoming")
      list = list
        .filter((a) => !a.done && new Date(a.due) >= new Date())
        .sort(byDue);
    if (view === "overdue")
      list = list
        .filter((a) => !a.done && new Date(a.due) < new Date())
        .sort(byDue);
    if (view === "all") list = list.sort(byDue);
    return list;
  }, [assignments, courseFilter, query, view]);

  function addOrUpdate(a /*: Partial<Assignment> & {id?:string} */) {
    if (!a.id) {
      /** @type {Assignment} */
      const n = {
        id: uid(),
        course: a.course || "",
        title: a.title || "",
        due: a.due || new Date().toISOString(),
        notes: a.notes || "",
        priority: a.priority || "Normal",
        remindMins: clamp(Number(a.remindMins || 30), 0, 7 * 24 * 60),
        done: false,
        createdAt: new Date().toISOString(),
      };
      setAssignments((prev) => [n, ...prev]);
    } else {
      setAssignments((prev) =>
        prev.map((x) =>
          x.id === a.id
            ? {
              ...x,
              ...a,
              remindMins: clamp(
                Number(a.remindMins ?? x.remindMins),
                0,
                7 * 24 * 60
              ),
            }
            : x
        )
      );
    }
  }

  function toggleDone(id) {
    setAssignments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, done: !a.done } : a))
    );
  }
  function remove(id) {
    setAssignments((prev) => prev.filter((a) => a.id !== id));
  }

  function enableNotifications() {
    if (!("Notification" in window)) {
      alert("Notifications are not supported in this browser.");
      return;
    }
    Notification.requestPermission().then((p) =>
      setNotifAllowed(p === "granted")
    );
  }

  function icsTimestamp(iso) {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    return (
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate()) +
      "T" +
      pad(d.getUTCHours()) +
      pad(d.getUTCMinutes()) +
      pad(d.getUTCSeconds()) +
      "Z"
    );
  }
  function makeICS(assignments) {
    const escape = (s) =>
      String(s || "").replace(/[\\,;]/g, (m) => ({
        "\\": "\\\\",
        ",": "\\,",
        ";": "\\;",
      })[m]);
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//HomeworkReminder//EN",
    ];
    for (const a of assignments) {
      const uidStr = `${a.id}@homework`;
      lines.push(
        "BEGIN:VEVENT",
        `UID:${uidStr}`,
        `DTSTAMP:${icsTimestamp(new Date().toISOString())}`,
        `DTSTART:${icsTimestamp(a.due)}`,
        `DTEND:${icsTimestamp(
          new Date(new Date(a.due).getTime() + 30 * 60000).toISOString()
        )}`,
        `SUMMARY:${escape(a.course)}: ${escape(a.title)}`,
        `DESCRIPTION:${escape(a.notes || "")}`,
        "END:VEVENT"
      );
    }
    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar" });
    return URL.createObjectURL(blob);
  }
  function exportICS(one) {
    const url = makeICS(one ? [one] : assignments);
    const a = document.createElement("a");
    a.href = url;
    a.download = one ? `${one.title}.ics` : `homework-all.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function exportJSON() {
    const blob = new Blob([JSON.stringify(assignments, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "homework.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function importJSON(file) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const arr = JSON.parse(String(r.result));
        if (Array.isArray(arr)) setAssignments(arr);
        else alert("Invalid file");
      } catch {
        alert("Could not import");
      }
    };
    r.readAsText(file);
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
      <header className="sticky top-0 z-10 backdrop-blur supports-[backdrop-filter]:bg-white/80 bg-white/60 border-b">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center gap-3">
          <ListChecks className="opacity-70" />
          <h1 className="text-xl font-bold">Homework Reminder</h1>
          <div className="ml-auto flex items-center gap-2">
            {!notifAllowed ? (
              <button
                onClick={enableNotifications}
                className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50"
                title="Grant browser permission to allow alerts"
              >
                <Bell size={16} />
                Enable Notifications
              </button>
            ) : (
              <button
                onClick={() => setNotifyEnabled((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50 ${notifyEnabled ? "" : "opacity-75"
                  }`}
                title={
                  notifyEnabled
                    ? "Turn off reminders (permission stays granted)"
                    : "Turn on reminders"
                }
              >
                {notifyEnabled ? <BellRing size={16} /> : <Bell size={16} />}
                {notifyEnabled ? "Alerts: On" : "Alerts: Off"}
              </button>
            )}
            <button
              onClick={() => exportICS()}
              className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50"
            >
              <CalendarPlus size={16} /> Export All (.ics)
            </button>
            <button
              onClick={exportJSON}
              className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50"
            >
              <Download size={16} /> Backup JSON
            </button>
            <label className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm hover:bg-gray-50 cursor-pointer">
              <Upload size={16} /> Import JSON
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) =>
                  e.target.files?.[0] && importJSON(e.target.files[0])
                }
              />
            </label>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 grid md:grid-cols-3 gap-6">
        <section className="md:col-span-1">
          <NewAssignmentCard onSubmit={addOrUpdate} />
          <div className="mt-6 space-y-3">
            <div className="rounded-2xl border bg-white p-4">
              <div className="flex items-center gap-2 mb-3 text-sm text-gray-600">
                <Search size={16} /> Search
              </div>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, course, notes…"
                className="w-full rounded-xl border px-3 py-2"
              />
            </div>
            <div className="rounded-2xl border bg-white p-4">
              <div className="flex items-center gap-2 mb-3 text-sm text-gray-600">
                <Filter size={16} /> Filter
              </div>
              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="w-full rounded-xl border px-3 py-2"
              >
                {courses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <TabBtn
                  active={view === "upcoming"}
                  onClick={() => setView("upcoming")}
                >
                  Upcoming
                </TabBtn>
                <TabBtn
                  active={view === "overdue"}
                  onClick={() => setView("overdue")}
                >
                  Overdue
                </TabBtn>
                <TabBtn active={view === "all"} onClick={() => setView("all")}>
                  All
                </TabBtn>
              </div>
            </div>
          </div>
        </section>

        <section className="md:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold">
              {view === "upcoming"
                ? "Upcoming Assignments"
                : view === "overdue"
                  ? "Overdue"
                  : "All Assignments"}
            </h2>
            <span className="text-sm text-gray-600">
              {assignments.length} total
            </span>
          </div>
          <div className="space-y-3">
            {filtered.length === 0 && (
              <div className="rounded-2xl border bg-white p-6 text-center text-gray-600">
                No assignments match this view.
              </div>
            )}
            {filtered.map((a) => (
              <AssignmentRow
                key={a.id}
                a={a}
                onToggle={() => toggleDone(a.id)}
                onDelete={() => remove(a.id)}
                onEdit={(patch) => addOrUpdate({ ...a, ...patch })}
                onExport={() => exportICS(a)}
              />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function TabBtn({ active, children, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-xl border px-3 py-2 ${active ? "bg-black text-white border-black" : "hover:bg-gray-50"
        }`}
    >
      {children}
    </button>
  );
}

function Badge({ children, tone = "gray" }) {
  const tones = {
    gray: "bg-gray-100 text-gray-800",
    green: "bg-green-100 text-green-800",
    red: "bg-red-100 text-red-800",
    yellow: "bg-yellow-100 text-yellow-800",
    blue: "bg-blue-100 text-blue-800",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function AssignmentRow({ a, onToggle, onDelete, onEdit, onExport }) {
  const mins = minsUntil(a.due);
  const overdue = !a.done && mins < 0;
  const soon = !a.done && mins >= 0 && mins <= 120;
  const tone = overdue ? "red" : soon ? "yellow" : "gray";

  return (
    <div className="rounded-2xl border bg-white p-4">
      <div className="flex items-start gap-3">
        <button
          onClick={onToggle}
          className={`mt-1 h-5 w-5 rounded border flex items-center justify-center ${a.done ? "bg-green-600 border-green-600" : ""
            }`}
          aria-label="toggle done"
        >
          {a.done && <Check className="text-white" size={14} />}
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3
              className={`text-base font-semibold ${a.done ? "line-through text-gray-400" : ""
                }`}
            >
              {a.title}
            </h3>
            <Badge tone={tone}>
              {overdue ? "Overdue" : soon ? "Due soon" : "Scheduled"}
            </Badge>
            <Badge
              tone={a.priority === "High" ? "red" : a.priority === "Normal" ? "blue" : "gray"}
            >
              {a.priority} Priority
            </Badge>
            <Badge tone="blue">{a.course}</Badge>
          </div>
          <div className="mt-1 text-sm text-gray-600 flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <Clock size={14} /> {formatDue(a.due)}
            </span>
            {!a.done && mins >= 0 && (
              <span>
                ({plural(Math.floor(mins / 60), "hr")} {plural(mins % 60, "min")} left)
              </span>
            )}
            {!!a.notes && <span className="opacity-80">• {a.notes}</span>}
          </div>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <button
              onClick={() => onEdit({})}
              className="rounded-xl border px-3 py-1.5 hover:bg-gray-50 inline-flex items-center gap-2"
            >
              <Edit size={16} /> Edit
            </button>
            <button
              onClick={onDelete}
              className="rounded-xl border px-3 py-1.5 hover:bg-gray-50 inline-flex items-center gap-2 text-red-700"
            >
              <Trash2 size={16} /> Delete
            </button>
            <button
              onClick={onExport}
              className="rounded-xl border px-3 py-1.5 hover:bg-gray-50 inline-flex items-center gap-2"
            >
              <CalendarPlus size={16} /> Add to Calendar
            </button>
          </div>
        </div>
        {!a.done && <ReminderPill mins={a.remindMins} />}
      </div>
    </div>
  );
}

function ReminderPill({ mins }) {
  return (
    <div className="shrink-0 rounded-xl border px-3 py-1.5 text-xs text-gray-700 bg-gray-50 inline-flex items-center gap-1">
      <Bell size={14} /> Remind {mins} min before
    </div>
  );
}

function NewAssignmentCard({ onSubmit }) {
  const [show, setShow] = useState(false);
  return (
    <div className="rounded-2xl border bg-white p-4">
      {show ? (
        <AssignmentForm
          onCancel={() => setShow(false)}
          onSave={(a) => {
            onSubmit(a);
            setShow(false);
          }}
        />
      ) : (
        <button
          onClick={() => setShow(true)}
          className="w-full rounded-xl border px-3 py-3 hover:bg-gray-50 inline-flex items-center gap-2 justify-center"
        >
          <Plus size={18} /> New Assignment
        </button>
      )}
    </div>
  );
}

function AssignmentForm({ initial, onSave, onCancel }) {
  const [course, setCourse] = useState(initial?.course || "");
  const [title, setTitle] = useState(initial?.title || "");
  const [due, setDue] = useState(
    initial?.due ? initial.due.slice(0, 16) : nowIsoLocal()
  );
  const [notes, setNotes] = useState(initial?.notes || "");
  const [priority, setPriority] = useState(initial?.priority || "Normal");
  const [remindMins, setRemind] = useState(initial?.remindMins || 30);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          ...(initial || {}),
          course,
          title,
          due: new Date(due).toISOString(),
          notes,
          priority,
          remindMins: Number(remindMins),
        });
      }}
      className="space-y-3"
    >
      <div>
        <label className="text-sm text-gray-600">Course</label>
        <input
          value={course}
          onChange={(e) => setCourse(e.target.value)}
          className="mt-1 w-full rounded-xl border px-3 py-2"
          placeholder="e.g., MATH 1080"
          required
        />
      </div>
      <div>
        <label className="text-sm text-gray-600">Title</label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 w-full rounded-xl border px-3 py-2"
          placeholder="e.g., Problem Set 5"
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-sm text-gray-600">Due (local)</label>
          <input
            type="datetime-local"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="mt-1 w-full rounded-xl border px-3 py-2"
            required
          />
        </div>
        <div>
          <label className="text-sm text-gray-600">Priority</label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="mt-1 w-full rounded-xl border px-3 py-2"
          >
            {PRIORITY.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-sm text-gray-600">Remind</label>
          <select
            value={remindMins}
            onChange={(e) => setRemind(e.target.value)}
            className="mt-1 w-full rounded-xl border px-3 py-2"
          >
            {[0, 5, 10, 15, 30, 60, 120, 240, 1440].map((n) => (
              <option key={n} value={n}>
                {n === 0 ? "At due time" : `${n} min before`}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm text-gray-600">Notes</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 w-full rounded-xl border px-3 py-2"
            placeholder="Optional"
          />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button className="rounded-xl bg-black text-white px-4 py-2 text-sm">
          Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border px-4 py-2 text-sm"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
