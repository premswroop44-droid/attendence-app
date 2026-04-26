import {
  activateCurrentNav,
  getAttendanceStatus,
  getLatestSunday,
  hideLoader,
  initializeState,
  markAllPresent,
  normalizeToSunday,
  resetAttendanceByDate,
  setAttendance,
  showLoader,
  showToast,
  toDateOnly,
} from "./app.js";

const pageState = {
  state: null,
  backendMode: "local",
  selectedSunday: toDateOnly(getLatestSunday()),
};

function renderStudents() {
  const container = document.getElementById("attendance-list");
  if (!container) return;

  if (!pageState.state.students.length) {
    container.innerHTML = "<p class='note'>No students found. Add from Students page.</p>";
    return;
  }

  container.innerHTML = pageState.state.students
    .map((student) => {
      const present = getAttendanceStatus(pageState.state, student.id, pageState.selectedSunday);
      return `
        <article class="student-card" data-id="${student.id}">
          <div class="student-head">
            <h3>${student.name}</h3>
            <span class="badge ${present ? "badge-gold" : ""}">${present ? "Present" : "Absent"}</span>
          </div>
          <div class="meta">
            <span><strong>Date:</strong> ${pageState.selectedSunday}</span>
          </div>
          <div class="status-row">
            <button class="btn ${present ? "present" : "btn-light"}" data-action="present">Present</button>
            <button class="btn ${!present ? "absent" : "btn-light"}" data-action="absent">Absent</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function bindEvents() {
  const dateInput = document.getElementById("attendance-date");
  const list = document.getElementById("attendance-list");
  const markAllBtn = document.getElementById("mark-all-present");
  const resetBtn = document.getElementById("reset-attendance");

  if (dateInput) {
    dateInput.value = pageState.selectedSunday;
    dateInput.addEventListener("change", (event) => {
      pageState.selectedSunday = normalizeToSunday(event.target.value);
      dateInput.value = pageState.selectedSunday;
      renderStudents();
    });
  }

  list?.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    const card = event.target.closest("[data-id]");
    if (!button || !card) return;

    const studentId = card.dataset.id;
    const action = button.dataset.action;
    const present = action === "present";

    const saved = await setAttendance(
      pageState.state,
      studentId,
      pageState.selectedSunday,
      present,
      pageState.backendMode
    );

    if (!saved.ok) {
      showToast(saved.error || "Attendance save failed.");
      return;
    }

    renderStudents();
    showToast("Attendance saved.");
  });

  markAllBtn?.addEventListener("click", async () => {
    const saved = await markAllPresent(pageState.state, pageState.selectedSunday, pageState.backendMode);
    if (!saved.ok) {
      showToast(saved.error || "Could not mark all present.");
      return;
    }
    renderStudents();
    showToast("All marked present.");
  });

  resetBtn?.addEventListener("click", async () => {
    const saved = await resetAttendanceByDate(pageState.state, pageState.selectedSunday, pageState.backendMode);
    if (!saved.ok) {
      showToast(saved.error || "Reset failed.");
      return;
    }
    renderStudents();
    showToast("Attendance reset for selected Sunday.");
  });
}

async function init() {
  showLoader();
  activateCurrentNav();

  const { state, backendMode, message } = await initializeState();
  pageState.state = state;
  pageState.backendMode = backendMode;

  bindEvents();
  renderStudents();

  if (backendMode === "local") {
    showToast(`Local mode: ${message}`);
  } else {
    showToast("Attendance synced with Appwrite.");
  }

  hideLoader();
}

init();
