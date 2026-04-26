import {
  activateCurrentNav,
  addToken,
  calculateStreak,
  getLatestSunday,
  hideLoader,
  initializeState,
  markGiftGiven,
  showLoader,
  showToast,
  toDateOnly,
} from "./app.js";

const pageState = {
  state: null,
  backendMode: "local",
  sundayDate: toDateOnly(getLatestSunday()),
};

function renderStreakLists(streak5, streak4) {
  const list5 = document.getElementById("streak5-list");
  const list4 = document.getElementById("streak4-list");

  if (list5) {
    list5.innerHTML = streak5.length
      ? streak5.map((s) => `<li>${s.name}</li>`).join("")
      : "<li class='note'>No student yet</li>";
  }

  if (list4) {
    list4.innerHTML = streak4.length
      ? streak4.map((s) => `<li>${s.name}</li>`).join("")
      : "<li class='note'>No student yet</li>";
  }
}

function renderGiftList(giftEligible) {
  const list = document.getElementById("gift-eligible-list");
  if (!list) return;

  if (!giftEligible.length) {
    list.innerHTML = "<li class='note'>No one eligible yet.</li>";
    return;
  }

  list.innerHTML = giftEligible
    .map(
      (student) => `
      <li data-id="${student.id}">
        <span class="${student.giftGiven ? "striked" : ""}">${student.name} (${student.streak} Sundays)</span>
        <button class="btn btn-primary" data-action="gift" ${student.giftGiven ? "disabled" : ""}>
          ${student.giftGiven ? "Gift Done" : "Gift De Diya"}
        </button>
      </li>
    `
    )
    .join("");
}

function renderTokenBoard(sortedStudents) {
  const container = document.getElementById("token-board");
  if (!container) return;

  if (!sortedStudents.length) {
    container.innerHTML = "<p class='note'>No students available.</p>";
    return;
  }

  container.innerHTML = sortedStudents
    .map((student) => {
      const special = Number(student.tokens || 0) >= 10;
      return `
        <article class="student-card" data-id="${student.id}">
          <div class="student-head">
            <h3>${student.name}${special ? " &#11088;" : ""}</h3>
            <span class="badge ${special ? "badge-gold" : ""}">${student.tokens || 0} Tokens</span>
          </div>
          <div class="action-row">
            <button class="btn btn-success" data-action="token">+ Add Token</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function render() {
  const studentsWithStreak = pageState.state.students.map((student) => ({
    ...student,
    streak: calculateStreak(pageState.state, student.id, pageState.sundayDate),
  }));

  const streak5 = studentsWithStreak.filter((s) => s.streak >= 5);
  const streak4 = studentsWithStreak.filter((s) => s.streak === 4);
  const sortedByTokens = [...studentsWithStreak].sort((a, b) => (b.tokens || 0) - (a.tokens || 0));

  renderStreakLists(streak5, streak4);
  renderGiftList(streak5);
  renderTokenBoard(sortedByTokens);
}

function bindEvents() {
  const giftList = document.getElementById("gift-eligible-list");
  const tokenBoard = document.getElementById("token-board");

  giftList?.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action='gift']");
    const item = event.target.closest("[data-id]");
    if (!button || !item) return;

    const result = await markGiftGiven(pageState.state, item.dataset.id, pageState.backendMode);
    if (!result.ok) {
      showToast(result.error || "Gift update failed.");
      return;
    }

    render();
    showToast("Gift marked as given.");
  });

  tokenBoard?.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action='token']");
    const card = event.target.closest("[data-id]");
    if (!button || !card) return;

    const result = await addToken(pageState.state, card.dataset.id, pageState.backendMode);
    if (!result.ok) {
      showToast(result.error || "Token add failed.");
      return;
    }

    render();
    showToast("Token added.");
  });
}

async function init() {
  showLoader();
  activateCurrentNav();

  const { state, backendMode, message } = await initializeState();
  pageState.state = state;
  pageState.backendMode = backendMode;

  bindEvents();
  render();

  if (backendMode === "local") {
    showToast(`Local mode: ${message}`);
  } else {
    showToast("Rewards synced with Appwrite.");
  }

  hideLoader();
}

init();
