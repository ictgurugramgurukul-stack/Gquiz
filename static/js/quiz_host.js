const quizId = document.querySelector(".host-shell").dataset.quizId;

const gate = document.getElementById("gate");
const content = document.getElementById("content");
const quizNameEyebrow = document.getElementById("quiz-name-eyebrow");
const quizStatusHeading = document.getElementById("quiz-status-heading");
const hostProgress = document.getElementById("host-progress");
const questionText = document.getElementById("question-text");
const answerText = document.getElementById("answer-text");
const revealBtn = document.getElementById("reveal-btn");
const startBtn = document.getElementById("start-btn");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const resetBtn = document.getElementById("reset-btn");
const teamScoreGrid = document.getElementById("team-score-grid");
const editLink = document.getElementById("edit-link");

editLink.href = `/admin/quizzes/${quizId}`;

let state = null; // { quiz, teams, questions }

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/admin/logout", { method: "POST" });
  } finally {
    window.location.href = "/";
  }
});

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

function renderTeams() {
  teamScoreGrid.innerHTML = state.teams
    .map(
      (team) => `
      <div class="team-score-card" data-team-id="${team.id}">
        <div class="team-score-name">${escapeHtml(team.name)}</div>
        <div class="team-score-value">${team.score}</div>
        <div class="team-score-buttons">
          <button type="button" class="score-btn minus" data-delta="-1">&minus;</button>
          <button type="button" class="score-btn plus" data-delta="1">+</button>
        </div>
      </div>`
    )
    .join("");

  teamScoreGrid.querySelectorAll(".team-score-card").forEach((card) => {
    const teamId = card.dataset.teamId;
    card.querySelectorAll(".score-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const result = await api(`/api/admin/quizzes/${quizId}/teams/${teamId}/award`, {
            method: "POST",
            body: { delta: Number(btn.dataset.delta) },
          });
          card.querySelector(".team-score-value").textContent = result.score;
        } catch (error) {
          showToast(error.message, "error");
        }
      });
    });
  });
}

function renderQuestion() {
  const { quiz, questions } = state;
  const idx = quiz.currentQuestion;
  const question = questions[idx];

  quizNameEyebrow.textContent = quiz.name;
  quizStatusHeading.textContent =
    quiz.status === "draft" ? "Ready to start" : quiz.status === "finished" ? "Quiz finished" : "Live";

  hostProgress.textContent = `Question ${idx + 1} of ${questions.length}`;
  questionText.textContent = question ? question.questionText || "(no question text yet)" : "";
  answerText.textContent = question ? question.answerText : "";
  answerText.style.display = "none";
  revealBtn.textContent = "Reveal answer";

  const isDraft = quiz.status === "draft";
  startBtn.style.display = isDraft ? "inline-flex" : "none";
  prevBtn.style.display = isDraft ? "none" : "inline-flex";
  nextBtn.style.display = isDraft ? "none" : "inline-flex";
  prevBtn.disabled = idx === 0;
  nextBtn.textContent = idx >= questions.length - 1 ? "Finish quiz" : "Next question →";
  nextBtn.disabled = quiz.status === "finished";
}

revealBtn.addEventListener("click", () => {
  const showing = answerText.style.display !== "none";
  answerText.style.display = showing ? "none" : "block";
  revealBtn.textContent = showing ? "Reveal answer" : "Hide answer";
});

startBtn.addEventListener("click", async () => {
  try {
    await api(`/api/admin/quizzes/${quizId}/start`, { method: "POST" });
    state.quiz.status = "live";
    state.quiz.currentQuestion = 0;
    renderQuestion();
  } catch (error) {
    showToast(error.message, "error");
  }
});

async function advance(direction) {
  try {
    const result = await api(`/api/admin/quizzes/${quizId}/advance`, {
      method: "POST",
      body: { direction },
    });
    state.quiz.currentQuestion = result.currentQuestion;
    state.quiz.status = result.status;
    renderQuestion();
  } catch (error) {
    showToast(error.message, "error");
  }
}

prevBtn.addEventListener("click", () => advance("prev"));
nextBtn.addEventListener("click", () => advance("next"));

resetBtn.addEventListener("click", async () => {
  if (!confirm("Reset scores and start over from question 1?")) return;
  try {
    await api(`/api/admin/quizzes/${quizId}/reset`, { method: "POST" });
    await loadQuiz();
    showToast("Quiz reset.", "success");
  } catch (error) {
    showToast(error.message, "error");
  }
});

async function loadQuiz() {
  const data = await api(`/api/admin/quizzes/${quizId}`);
  state = data;
  renderTeams();
  renderQuestion();
}

(async function init() {
  try {
    await api("/api/admin/me");
  } catch {
    window.location.href = "/admin-login";
    return;
  }

  try {
    await loadQuiz();
    gate.style.display = "none";
    content.style.display = "block";
  } catch (error) {
    showToast(error.message || "Could not load this quiz.", "error");
    window.location.href = "/admin";
  }
})();
