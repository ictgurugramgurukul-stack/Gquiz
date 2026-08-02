const quizId = document.querySelector(".dashboard-shell").dataset.quizId;

const gate = document.getElementById("gate");
const content = document.getElementById("content");
const quizTitleHeading = document.getElementById("quiz-title-heading");
const hostLink = document.getElementById("host-link");
const nameForm = document.getElementById("name-form");
const quizNameInput = document.getElementById("quiz-name-input");
const saveNameBtn = document.getElementById("save-name-btn");
const teamsList = document.getElementById("teams-list");
const questionsList = document.getElementById("questions-list");

hostLink.href = `/admin/quizzes/${quizId}/host`;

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

function renderTeams(teams) {
  teamsList.innerHTML = teams
    .map(
      (team) => `
      <div class="team-edit-row" data-team-id="${team.id}">
        <div class="field">
          <input type="text" class="team-name-input" value="${escapeHtml(team.name)}" />
        </div>
        <button type="button" class="btn btn-outline btn-sm save-team-btn">Save</button>
      </div>`
    )
    .join("");

  teamsList.querySelectorAll(".team-edit-row").forEach((row) => {
    const teamId = row.dataset.teamId;
    const input = row.querySelector(".team-name-input");
    const btn = row.querySelector(".save-team-btn");
    btn.addEventListener("click", async () => {
      setLoading(btn, true, "Saving…");
      try {
        await api(`/api/admin/quizzes/${quizId}/teams/${teamId}`, {
          method: "PUT",
          body: { name: input.value.trim() },
        });
        showToast("Team saved.", "success");
      } catch (error) {
        showToast(error.message, "error");
      } finally {
        setLoading(btn, false);
      }
    });
  });
}

function renderQuestions(questions) {
  questionsList.innerHTML = questions
    .map(
      (q) => `
      <div class="question-card" data-question-id="${q.id}">
        <div class="question-card-head">
          <span class="question-number">Question ${q.position}</span>
        </div>
        <div class="field">
          <label>Question text</label>
          <textarea rows="2" class="question-text-input">${escapeHtml(q.questionText)}</textarea>
        </div>
        <div class="two-col">
          <div class="field">
            <label>Answer / notes (for you only)</label>
            <input type="text" class="answer-text-input" value="${escapeHtml(q.answerText)}" />
          </div>
          <div class="field">
            <label>Points</label>
            <input type="number" class="points-input" value="${q.points}" min="0" />
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-sm save-question-btn">Save question</button>
      </div>`
    )
    .join("");

  questionsList.querySelectorAll(".question-card").forEach((card) => {
    const questionId = card.dataset.questionId;
    const btn = card.querySelector(".save-question-btn");
    btn.addEventListener("click", async () => {
      setLoading(btn, true, "Saving…");
      try {
        await api(`/api/admin/quizzes/${quizId}/questions/${questionId}`, {
          method: "PUT",
          body: {
            questionText: card.querySelector(".question-text-input").value.trim(),
            answerText: card.querySelector(".answer-text-input").value.trim(),
            points: Number(card.querySelector(".points-input").value) || 0,
          },
        });
        showToast("Question saved.", "success");
      } catch (error) {
        showToast(error.message, "error");
      } finally {
        setLoading(btn, false);
      }
    });
  });
}

nameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setLoading(saveNameBtn, true, "Saving…");
  try {
    await api(`/api/admin/quizzes/${quizId}`, {
      method: "PUT",
      body: { name: quizNameInput.value.trim() },
    });
    quizTitleHeading.textContent = quizNameInput.value.trim();
    showToast("Quiz name saved.", "success");
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    setLoading(saveNameBtn, false);
  }
});

(async function init() {
  try {
    await api("/api/admin/me");
  } catch {
    window.location.href = "/admin-login";
    return;
  }

  try {
    const data = await api(`/api/admin/quizzes/${quizId}`);
    quizTitleHeading.textContent = data.quiz.name;
    quizNameInput.value = data.quiz.name;
    renderTeams(data.teams);
    renderQuestions(data.questions);
    gate.style.display = "none";
    content.style.display = "block";
  } catch (error) {
    showToast(error.message || "Could not load this quiz.", "error");
    window.location.href = "/admin";
  }
})();
