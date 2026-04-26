import {
  createStudentRemote,
  deleteStudentRemote,
  isBackendReady,
  listAttendanceRemote,
  listStudentsRemote,
  listTokensRemote,
  updateStudentRemote,
  upsertAttendanceRemote,
  upsertTokenRemote,
} from "./appwrite.js";

const LOCAL_KEY = "balSanskarMultiPageBackup_v1";

function localId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

function getDefaultLocalState() {
  return {
    students: [
      { id: localId("stu"), name: "Aarav Sharma", tokens: 2, giftGiven: false },
      { id: localId("stu"), name: "Diya Verma", tokens: 1, giftGiven: false },
    ],
    attendance: [],
    tokens: [],
  };
}

export function loadLocalState() {
  const raw = localStorage.getItem(LOCAL_KEY);
  if (!raw) {
    const fallback = getDefaultLocalState();
    saveLocalState(fallback);
    return fallback;
  }

  try {
    const parsed = JSON.parse(raw);
    return {
      students: Array.isArray(parsed.students) ? parsed.students : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
    };
  } catch (error) {
    const fallback = getDefaultLocalState();
    saveLocalState(fallback);
    return fallback;
  }
}

export function saveLocalState(state) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
}

function mapRemoteStudents(remoteStudents, remoteTokens) {
  const tokenMap = new Map();
  for (const tokenDoc of remoteTokens) {
    tokenMap.set(tokenDoc.studentId, Number(tokenDoc.totalTokens || 0));
  }

  return remoteStudents.map((doc) => ({
    id: doc.$id,
    name: doc.name,
    tokens: tokenMap.get(doc.$id) ?? Number(doc.tokens || 0),
    giftGiven: Boolean(doc.giftGiven),
  }));
}

function mapRemoteAttendance(remoteAttendance) {
  return remoteAttendance.map((doc) => ({
    id: doc.$id,
    studentId: doc.studentId,
    date: doc.date,
    present: Boolean(doc.present),
  }));
}

async function fetchRemoteState() {
  if (!isBackendReady()) return { ok: false, error: "Backend IDs not configured." };

  const [studentsRes, attendanceRes, tokensRes] = await Promise.all([
    listStudentsRemote(),
    listAttendanceRemote(),
    listTokensRemote(),
  ]);

  if (!studentsRes.ok || !attendanceRes.ok || !tokensRes.ok) {
    return { ok: false, error: studentsRes.error || attendanceRes.error || tokensRes.error };
  }

  return {
    ok: true,
    data: {
      students: mapRemoteStudents(studentsRes.data, tokensRes.data),
      attendance: mapRemoteAttendance(attendanceRes.data),
      tokens: tokensRes.data.map((doc) => ({ id: doc.$id, studentId: doc.studentId, totalTokens: Number(doc.totalTokens || 0) })),
    },
  };
}

async function seedRemoteFromLocal(localState) {
  for (const student of localState.students) {
    const created = await createStudentRemote({
      name: student.name,
      tokens: Number(student.tokens || 0),
      giftGiven: Boolean(student.giftGiven),
    });
    if (!created.ok) return;

    await upsertTokenRemote(created.data.$id, Number(student.tokens || 0));

    const relatedAttendance = localState.attendance.filter((a) => a.studentId === student.id);
    for (const row of relatedAttendance) {
      await upsertAttendanceRemote(created.data.$id, row.date, Boolean(row.present));
    }
  }
}

export async function initializeState() {
  const localState = loadLocalState();
  const remote = await fetchRemoteState();

  if (!remote.ok) {
    return { state: localState, backendMode: "local", message: remote.error };
  }

  if (remote.data.students.length === 0 && localState.students.length > 0) {
    await seedRemoteFromLocal(localState);
    const refreshed = await fetchRemoteState();
    if (refreshed.ok) {
      saveLocalState(refreshed.data);
      return { state: refreshed.data, backendMode: "remote", message: "Remote seeded from local backup." };
    }
  }

  saveLocalState(remote.data);
  return { state: remote.data, backendMode: "remote", message: "Connected to Appwrite." };
}

export function showLoader() {
  document.getElementById("loader")?.classList.remove("hidden");
}

export function hideLoader() {
  setTimeout(() => document.getElementById("loader")?.classList.add("hidden"), 450);
}

export function showToast(message) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => toast.remove(), 2200);
}

export function activateCurrentNav() {
  const page = document.body.dataset.page;
  document.querySelectorAll("[data-nav]").forEach((link) => {
    if (link.dataset.nav === page) link.classList.add("active");
  });
}

export function toDateOnly(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLatestSunday(date = new Date()) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - copy.getDay());
  return copy;
}

export function normalizeToSunday(dateString) {
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return toDateOnly(getLatestSunday());
  return toDateOnly(getLatestSunday(date));
}

export function getAttendanceStatus(state, studentId, date) {
  const entry = state.attendance.find((a) => a.studentId === studentId && a.date === date);
  return entry ? Boolean(entry.present) : false;
}

export function calculateStreak(state, studentId, upToDate) {
  let streak = 0;
  const checkDate = new Date(`${upToDate}T00:00:00`);

  for (let i = 0; i < 60; i += 1) {
    const sunday = toDateOnly(checkDate);
    const present = getAttendanceStatus(state, studentId, sunday);
    if (!present) break;
    streak += 1;
    checkDate.setDate(checkDate.getDate() - 7);
  }

  return streak;
}

export function buildDashboard(state, sundayDate) {
  const totalStudents = state.students.length;
  const presentToday = state.students.filter((s) => getAttendanceStatus(state, s.id, sundayDate)).length;
  const absentToday = totalStudents - presentToday;

  const topStudents = [...state.students]
    .sort((a, b) => {
      if ((b.tokens || 0) !== (a.tokens || 0)) return (b.tokens || 0) - (a.tokens || 0);
      return calculateStreak(state, b.id, sundayDate) - calculateStreak(state, a.id, sundayDate);
    })
    .slice(0, 3)
    .map((s) => s.name);

  return { totalStudents, presentToday, absentToday, topStudents };
}

export function upsertLocalAttendance(state, studentId, date, present) {
  const existing = state.attendance.find((a) => a.studentId === studentId && a.date === date);
  if (existing) {
    existing.present = Boolean(present);
  } else {
    state.attendance.push({ id: localId("att"), studentId, date, present: Boolean(present) });
  }
}

export function upsertLocalToken(state, studentId, totalTokens) {
  const existing = state.tokens.find((t) => t.studentId === studentId);
  if (existing) {
    existing.totalTokens = Number(totalTokens || 0);
  } else {
    state.tokens.push({ id: localId("tok"), studentId, totalTokens: Number(totalTokens || 0) });
  }
}

export async function addStudent(state, name, backendMode) {
  const payload = { name: name.trim(), tokens: 0, giftGiven: false };

  if (backendMode === "remote") {
    const created = await createStudentRemote(payload);
    if (created.ok) {
      const student = { id: created.data.$id, ...payload };
      state.students.push(student);
      await upsertTokenRemote(student.id, 0);
      upsertLocalToken(state, student.id, 0);
      saveLocalState(state);
      return { ok: true, data: student };
    }
    return { ok: false, error: created.error };
  }

  const student = { id: localId("stu"), ...payload };
  state.students.push(student);
  upsertLocalToken(state, student.id, 0);
  saveLocalState(state);
  return { ok: true, data: student };
}

export async function editStudent(state, studentId, name, backendMode) {
  if (backendMode === "remote") {
    const updated = await updateStudentRemote(studentId, { name: name.trim() });
    if (!updated.ok) return { ok: false, error: updated.error };
  }

  const student = state.students.find((s) => s.id === studentId);
  if (!student) return { ok: false, error: "Student not found." };
  student.name = name.trim();
  saveLocalState(state);
  return { ok: true };
}

export async function removeStudent(state, studentId, backendMode) {
  if (backendMode === "remote") {
    const deleted = await deleteStudentRemote(studentId);
    if (!deleted.ok) return { ok: false, error: deleted.error };
  }

  state.students = state.students.filter((s) => s.id !== studentId);
  state.attendance = state.attendance.filter((a) => a.studentId !== studentId);
  state.tokens = state.tokens.filter((t) => t.studentId !== studentId);
  saveLocalState(state);
  return { ok: true };
}

export async function setAttendance(state, studentId, date, present, backendMode) {
  if (backendMode === "remote") {
    const saved = await upsertAttendanceRemote(studentId, date, Boolean(present));
    if (!saved.ok) return { ok: false, error: saved.error };
    const existing = state.attendance.find((a) => a.studentId === studentId && a.date === date);
    if (existing) {
      existing.present = Boolean(present);
      existing.id = saved.data.$id;
    } else {
      state.attendance.push({ id: saved.data.$id, studentId, date, present: Boolean(present) });
    }
  } else {
    upsertLocalAttendance(state, studentId, date, present);
  }

  saveLocalState(state);
  return { ok: true };
}

export async function addToken(state, studentId, backendMode) {
  const student = state.students.find((s) => s.id === studentId);
  if (!student) return { ok: false, error: "Student not found." };

  student.tokens = Number(student.tokens || 0) + 1;

  if (backendMode === "remote") {
    const [studentSaved, tokenSaved] = await Promise.all([
      updateStudentRemote(studentId, { tokens: student.tokens }),
      upsertTokenRemote(studentId, student.tokens),
    ]);

    if (!studentSaved.ok || !tokenSaved.ok) {
      return { ok: false, error: studentSaved.error || tokenSaved.error };
    }
  }

  upsertLocalToken(state, studentId, student.tokens);
  saveLocalState(state);
  return { ok: true, tokens: student.tokens };
}

export async function markGiftGiven(state, studentId, backendMode) {
  const student = state.students.find((s) => s.id === studentId);
  if (!student) return { ok: false, error: "Student not found." };

  student.giftGiven = true;

  if (backendMode === "remote") {
    const saved = await updateStudentRemote(studentId, { giftGiven: true });
    if (!saved.ok) return { ok: false, error: saved.error };
  }

  saveLocalState(state);
  return { ok: true };
}

export async function markAllPresent(state, date, backendMode) {
  for (const student of state.students) {
    const saved = await setAttendance(state, student.id, date, true, backendMode);
    if (!saved.ok) return saved;
  }
  return { ok: true };
}

export async function resetAttendanceByDate(state, date, backendMode) {
  for (const student of state.students) {
    const saved = await setAttendance(state, student.id, date, false, backendMode);
    if (!saved.ok) return saved;
  }
  return { ok: true };
}

async function renderDashboardPage() {
  showLoader();
  activateCurrentNav();

  const sunday = toDateOnly(getLatestSunday());
  const { state, backendMode, message } = await initializeState();

  const stats = buildDashboard(state, sunday);
  const streak5 = state.students.filter((s) => calculateStreak(state, s.id, sunday) >= 5);
  const token10 = state.students.filter((s) => Number(s.tokens || 0) >= 10);

  const totalEl = document.getElementById("total-students");
  const presentEl = document.getElementById("present-today");
  const absentEl = document.getElementById("absent-today");
  const topEl = document.getElementById("top-students");
  const streak5El = document.getElementById("streak5-list");
  const token10El = document.getElementById("token10-list");

  if (totalEl) totalEl.textContent = String(stats.totalStudents);
  if (presentEl) presentEl.textContent = String(stats.presentToday);
  if (absentEl) absentEl.textContent = String(stats.absentToday);
  if (topEl) topEl.textContent = stats.topStudents.length ? stats.topStudents.join(", ") : "-";

  if (streak5El) {
    streak5El.innerHTML = streak5.length
      ? streak5.map((s) => `<li>${s.name}</li>`).join("")
      : "<li class='note'>No 5-Sunday streak yet.</li>";
  }

  if (token10El) {
    token10El.innerHTML = token10.length
      ? token10.map((s) => `<li>${s.name} <span class='highlight-star'>(10+)</span></li>`).join("")
      : "<li class='note'>No 10+ token student yet.</li>";
  }

  showToast(backendMode === "remote" ? "Appwrite connected." : `Local mode: ${message}`);
  hideLoader();
}

if (document.body?.dataset.page === "dashboard") {
  renderDashboardPage();
}
