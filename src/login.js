/**
 * LOGIN PAGE SCRIPT
 */

const form = document.getElementById("login-form");
const errorEl = document.getElementById("login-error");
const submitBtn = document.getElementById("submit-btn");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorEl.classList.remove("show");
  errorEl.textContent = "";

  const username = document.getElementById("username").value;
  const password = document.getElementById("password").value;

  submitBtn.disabled = true;
  submitBtn.textContent = "Signing in...";

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();

    if (!res.ok) {
      errorEl.textContent = data.error || "Login failed. Please try again.";
      errorEl.classList.add("show");
      submitBtn.disabled = false;
      submitBtn.textContent = "Sign In";
      return;
    }

    // Store token in localStorage
    localStorage.setItem("authToken", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    // Redirect to dashboard
    window.location.href = "/";
  } catch (error) {
    errorEl.textContent = "Connection error. Please try again.";
    errorEl.classList.add("show");
    submitBtn.disabled = false;
    submitBtn.textContent = "Sign In";
  }
});
