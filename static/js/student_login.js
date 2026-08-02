const loginForm = document.getElementById("login-form");
const profileForm = document.getElementById("profile-form");
const step1 = document.getElementById("step1");
const step2 = document.getElementById("step2");
const loginBtn = document.getElementById("login-btn");
const togglePw = document.getElementById("toggle-pw");
const passwordInput = document.getElementById("password");
let selectedLevel = null;

// Preselect a class if it was passed in the URL, e.g. /student-login?class=5
const params = new URLSearchParams(window.location.search);
const preselect = params.get("class");

const EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="m1 1 22 22"/><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a20.3 20.3 0 0 1 5.06-5.94M9.9 4.24A10.9 10.9 0 0 1 12 4c7 0 11 7 11 7a20.3 20.3 0 0 1-3.22 4.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;

togglePw.addEventListener("click", () => {
  const showing = passwordInput.type === "text";
  passwordInput.type = showing ? "password" : "text";
  togglePw.innerHTML = showing ? EYE : EYE_OFF;
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = document.getElementById("email").value.trim();
  const password = passwordInput.value;

  setLoading(loginBtn, true, "Checking…");
  try {
    const result = await api("/api/student/login", { method: "POST", body: { email, password } });
    if (!result.ok) {
      showToast("Wrong email or password. Please ask your teacher.", "error");
      return;
    }
    step1.style.display = "none";
    step2.style.display = "block";
    if (preselect) {
      const btn = document.querySelector(`.class-pill[data-level="${preselect}"]`);
      if (btn) btn.click();
    }
  } catch {
    showToast("Could not sign in right now. Please try again.", "error");
  } finally {
    setLoading(loginBtn, false);
  }
});

document.querySelectorAll(".class-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".class-pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedLevel = Number(btn.dataset.level);
  });
});

profileForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.getElementById("name").value.trim();
  if (!name || !selectedLevel) {
    showToast("Please enter your name and select your class.", "error");
    return;
  }
  localStorage.setItem(
    "gurukul_student_session",
    JSON.stringify({ name, classLevel: selectedLevel, startedAt: Date.now() }),
  );
  window.location.href = "/student";
});
