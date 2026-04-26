import {
  activateCurrentNav,
  addStudent,
  editStudent,
  hideLoader,
  initializeState,
  removeStudent,
  showLoader,
  showToast,
} from "./app.js";

const pageState = {
  state: null,
  backendMode: "local",
  search: "",
};

function setFormMode(mode, student = null) {
  const saveBtn = document.getElementById("save-student");
  const cancelBtn = document.getElementById("cancel-edit");
  const idInput = document.getElementById("student-id");
  const nameInput = document.getElementById("student-name");

  if (!saveBtn || !cancelBtn || !idInput || !nameInput) return;

  if (mode === "edit" && student) {
    saveBtn.textContent = "Update Student";
    cancelBtn.style.display = "inline-block";
    idInput.value = student.id;
    nameInput.value = student.name;
  } else {
    saveBtn.textContent = "Add Student";
    cancelBtn.style.display = "none";
    idInput.value = "";
    nameInput.value = "";
  }
}

function filteredStudents() {
  const query = pageState.search.trim().toLowerCase();
  if (!query) return pageState.state.students;
  return pageState.state.students.filter((s) => s.name.toLowerCase().includes(query));
}

function renderList() {
  const container = document.getElementById("students-list");
  if (!container) return;

  const rows = filteredStudents();
  if (!rows.length) {
    container.innerHTML = "<p class='note'>No students found.</p>";
    return;
  }

  container.innerHTML = rows
    .map(
      (student) => `
      <article class="student-card" data-id="${student.id}">
        <div class="student-head">
          <h3>${student.name}</h3>
          <span class="badge ${student.giftGiven ? "badge-gold" : ""}">${student.giftGiven ? "Gift Given" : "Gift Pending"}</span>
        </div>
        <div class="meta">
          <span><strong>Tokens:</strong> ${student.tokens || 0}</span>
        </div>
        <div class="action-row">
          <button class="btn btn-info" data-action="edit">Edit</button>
          <button class="btn btn-danger" data-action="delete">Delete</button>
        </div>
      </article>
    `
    )
    .join("");
}

function bindEvents() {
  const form = document.getElementById("student-form");
  const searchInput = document.getElementById("search-students");
  const list = document.getElementById("students-list");
  const cancelBtn = document.getElementById("cancel-edit");

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const idInput = document.getElementById("student-id");
    const nameInput = document.getElementById("student-name");
    if (!idInput || !nameInput) return;

    const name = nameInput.value.trim();
    if (!name) return;

    let result;
    if (idInput.value) {
      result = await editStudent(pageState.state, idInput.value, name, pageState.backendMode);
      if (result.ok) showToast("Student updated.");
    } else {
      result = await addStudent(pageState.state, name, pageState.backendMode);
      if (result.ok) showToast("Student added.");
    }

    if (!result.ok) {
      showToast(result.error || "Student save failed.");
      return;
    }

    setFormMode("add");
    renderList();
  });

  cancelBtn?.addEventListener("click", () => setFormMode("add"));

  searchInput?.addEventListener("input", (event) => {
    pageState.search = event.target.value;
    renderList();
  });

  list?.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    const card = event.target.closest("[data-id]");
    if (!button || !card) return;

    const studentId = card.dataset.id;
    const action = button.dataset.action;
    const student = pageState.state.students.find((s) => s.id === studentId);
    if (!student) return;

    if (action === "edit") {
      setFormMode("edit", student);
      return;
    }

    if (action === "delete") {
      const proceed = window.confirm("Delete this student?");
      if (!proceed) return;

      const result = await removeStudent(pageState.state, studentId, pageState.backendMode);
      if (!result.ok) {
        showToast(result.error || "Delete failed.");
        return;
      }

      setFormMode("add");
      renderList();
      showToast("Student deleted.");
    }
  });
}

async function init() {
  showLoader();
  activateCurrentNav();

  const { state, backendMode, message } = await initializeState();
  pageState.state = state;
  pageState.backendMode = backendMode;

  setFormMode("add");
  bindEvents();
  renderList();

  if (backendMode === "local") {
    showToast(`Local mode: ${message}`);
  } else {
    showToast("Students synced with Appwrite.");
  }

  hideLoader();
}

init();
