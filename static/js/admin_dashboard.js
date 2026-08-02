const EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="m1 1 22 22"/><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a20.3 20.3 0 0 1 5.06-5.94M9.9 4.24A10.9 10.9 0 0 1 12 4c7 0 11 7 11 7a20.3 20.3 0 0 1-3.22 4.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;

const gate = document.getElementById("gate");
const dashboard = document.getElementById("dashboard");
const signedInAs = document.getElementById("signed-in-as");
const studentLoading = document.getElementById("student-account-loading");
const studentForm = document.getElementById("student-form");
const studentEmailInput = document.getElementById("student-email");
const studentPasswordInput = document.getElementById("student-password");
const toggleStudentPw = document.getElementById("toggle-student-pw");
const saveStudentBtn = document.getElementById("save-student-btn");

toggleStudentPw.addEventListener("click", () => {
  const showing = studentPasswordInput.type === "text";
  studentPasswordInput.type = showing ? "password" : "text";
  toggleStudentPw.innerHTML = showing ? EYE : EYE_OFF;
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/admin/logout", { method: "POST" });
  } finally {
    window.location.href = "/";
  }
});

async function loadStudentCredentials() {
  try {
    const creds = await api("/api/admin/student-credentials");
    studentEmailInput.value = creds.email;
    studentPasswordInput.value = creds.password;
  } catch {
    showToast("Could not load the student account.", "error");
  } finally {
    studentLoading.style.display = "none";
    studentForm.style.display = "grid";
  }
}

studentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setLoading(saveStudentBtn, true, "Saving…");
  try {
    await api("/api/admin/student-credentials", {
      method: "POST",
      body: { email: studentEmailInput.value.trim(), password: studentPasswordInput.value },
    });
    showToast("Student login updated.", "success");
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    setLoading(saveStudentBtn, false);
  }
});

// --- quizzes ---------------------------------------------------------------

const quizListLoading = document.getElementById("quiz-list-loading");
const quizList = document.getElementById("quiz-list");
const showNewQuizBtn = document.getElementById("show-new-quiz-btn");
const newQuizForm = document.getElementById("new-quiz-form");
const cancelNewQuizBtn = document.getElementById("cancel-new-quiz-btn");
const quizNameInput = document.getElementById("quiz-name");
const quizTeamsInput = document.getElementById("quiz-teams");
const quizQuestionsInput = document.getElementById("quiz-questions");
const createQuizBtn = document.getElementById("create-quiz-btn");

const STATUS_LABEL = { draft: "Draft", live: "Live", finished: "Finished" };

showNewQuizBtn.addEventListener("click", () => {
  newQuizForm.style.display = "grid";
  showNewQuizBtn.style.display = "none";
  quizNameInput.focus();
});

cancelNewQuizBtn.addEventListener("click", () => {
  newQuizForm.style.display = "none";
  showNewQuizBtn.style.display = "inline-flex";
  newQuizForm.reset();
});

function renderQuizzes(quizzes) {
  if (!quizzes.length) {
    quizList.innerHTML = `<div class="empty-state">No quizzes yet — create your first one below.</div>`;
    quizList.style.display = "block";
    return;
  }

  quizList.innerHTML = quizzes
    .map((quiz) => {
      const statusLabel = STATUS_LABEL[quiz.status] || quiz.status;
      return `
      <div class="quiz-row" data-quiz-id="${quiz.id}">
        <div>
          <div class="quiz-row-name">${escapeHtml(quiz.name)}<span class="status-tag ${quiz.status}">${statusLabel}</span></div>
          <div class="quiz-row-meta">${quiz.numTeams} team${quiz.numTeams === 1 ? "" : "s"} · ${quiz.numQuestions} question${quiz.numQuestions === 1 ? "" : "s"}</div>
        </div>
        <div class="quiz-row-actions">
          <a class="btn btn-outline btn-sm" href="/admin/quizzes/${quiz.id}">Edit</a>
          <a class="btn btn-primary btn-sm" style="width:auto" href="/admin/quizzes/${quiz.id}/host">Host</a>
          <button type="button" class="btn btn-ghost btn-sm delete-quiz-btn" data-quiz-id="${quiz.id}">Delete</button>
        </div>
      </div>`;
    })
    .join("");
  quizList.style.display = "flex";

  quizList.querySelectorAll(".delete-quiz-btn").forEach((btn) => {
    btn.addEventListener("click", () => deleteQuiz(btn.dataset.quizId));
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

async function loadQuizzes() {
  quizListLoading.style.display = "flex";
  quizList.style.display = "none";
  try {
    const data = await api("/api/admin/quizzes");
    renderQuizzes(data.quizzes);
  } catch {
    showToast("Could not load quizzes.", "error");
  } finally {
    quizListLoading.style.display = "none";
  }
}

async function deleteQuiz(quizId) {
  if (!confirm("Delete this quiz? This can't be undone.")) return;
  try {
    await api(`/api/admin/quizzes/${quizId}`, { method: "DELETE" });
    showToast("Quiz deleted.", "success");
    await loadQuizzes();
  } catch (error) {
    showToast(error.message, "error");
  }
}

newQuizForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setLoading(createQuizBtn, true, "Creating…");
  try {
    const quiz = await api("/api/admin/quizzes", {
      method: "POST",
      body: {
        name: quizNameInput.value.trim(),
        numTeams: Number(quizTeamsInput.value),
        numQuestions: Number(quizQuestionsInput.value),
      },
    });
    showToast("Quiz created — add your questions next.", "success");
    window.location.href = `/admin/quizzes/${quiz.quiz.id}`;
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    setLoading(createQuizBtn, false);
  }
});

(async function init() {
  try {
    const me = await api("/api/admin/me");
    signedInAs.textContent = `Signed in as ${me.email}`;
    gate.style.display = "none";
    dashboard.style.display = "block";
    await loadStudentCredentials();
    await loadQuizzes();
  } catch {
    window.location.href = "/admin-login";
  }
})();
