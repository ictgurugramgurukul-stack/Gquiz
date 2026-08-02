const loadingCard = document.getElementById("loading-card");
const authCard = document.getElementById("auth-card");
const cardTitle = document.getElementById("card-title");
const cardSub = document.getElementById("card-sub");
const confirmField = document.getElementById("confirm-field");
const confirmInput = document.getElementById("confirm-password");
const passwordInput = document.getElementById("password");
const submitBtn = document.getElementById("submit-btn");
const authForm = document.getElementById("auth-form");

let bootstrapping = false;

(async function init() {
  try {
    const { exists } = await api("/api/admin/exists");
    bootstrapping = !exists;
  } catch {
    bootstrapping = false;
  }

  if (bootstrapping) {
    cardTitle.textContent = "Create the admin account";
    cardSub.textContent =
      "No admin account exists yet. Set one up now — this is a one-time step.";
    confirmField.style.display = "block";
    confirmInput.required = true;
    passwordInput.minLength = 8;
    passwordInput.autocomplete = "new-password";
    submitBtn.textContent = "Create admin account";
  } else {
    submitBtn.textContent = "Sign in";
  }

  loadingCard.style.display = "none";
  authCard.style.display = "block";
})();

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = document.getElementById("email").value.trim();
  const password = passwordInput.value;

  if (bootstrapping && password !== confirmInput.value) {
    showToast("Passwords do not match.", "error");
    return;
  }

  setLoading(submitBtn, true, bootstrapping ? "Creating…" : "Signing in…");
  try {
    if (bootstrapping) {
      await api("/api/admin/register", { method: "POST", body: { email, password } });
      showToast("Admin account created!", "success");
    } else {
      await api("/api/admin/login", { method: "POST", body: { email, password } });
      showToast("Welcome back!", "success");
    }
    window.location.href = "/admin";
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    setLoading(submitBtn, false);
  }
});
