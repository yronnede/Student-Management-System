/**
 * STUDENT MANAGEMENT SYSTEM — FRONTEND LOGIC (ROLE-BASED)
 * With authentication and role-specific dashboards
 */

const API = "/api/students";
let allStudents = [];
let deletingId = null;
let currentUser = null;
let authToken = null;

/* ============ AUTHENTICATION ============ */

function getAuthHeader() {
  return { Authorization: `Bearer ${authToken}` };
}

async function initAuth() {
  authToken = localStorage.getItem("authToken");
  const userStr = localStorage.getItem("user");

  if (!authToken || !userStr) {
    window.location.href = "/login.html";
    return;
  }

  currentUser = JSON.parse(userStr);
  document.getElementById("app-main").style.display = "flex";
  document.getElementById("login-required").style.display = "none";

  setupUI();
  loadDashboard();
}

function setupUI() {
  // Set user info
  document.getElementById("user-role").textContent = currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1);
  document.getElementById("user-name").textContent = currentUser.fullName;
  document.getElementById("user-email").textContent = currentUser.email;

  // Build navigation based on role
  const navMenu = document.getElementById("nav-menu");
  navMenu.innerHTML = "";

  if (currentUser.role === "admin") {
    addNavItem("Dashboard", "dashboard-view", navMenu, true);
    addNavItem("Students", "students-view", navMenu);
    addNavItem("Users", "admin-users-view", navMenu);
  } else if (currentUser.role === "teacher") {
    addNavItem("Dashboard", "dashboard-view", navMenu, true);
    addNavItem("My Students", "students-view", navMenu);
    document.getElementById("students-title").textContent = "My Students";
  } else if (currentUser.role === "student") {
    addNavItem("Dashboard", "dashboard-view", navMenu, true);
    addNavItem("My Profile", "student-profile-view", navMenu);
    document.getElementById("dashboard-sub").textContent = "Your academic information.";
  }

  // Setup logout
  document.getElementById("logout-btn").addEventListener("click", logout);
}

function addNavItem(label, viewId, container, isActive = false) {
  const btn = document.createElement("button");
  btn.className = `nav-item${isActive ? " is-active" : ""}`;
  btn.dataset.view = viewId;
  btn.innerHTML = `<span class="nav-dot"></span> ${label}`;
  btn.addEventListener("click", () => switchView(viewId));
  container.appendChild(btn);
}

function switchView(viewId) {
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("is-active"));
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("is-active"));

  const btn = document.querySelector(`[data-view="${viewId}"]`);
  if (btn) btn.classList.add("is-active");

  const view = document.getElementById(viewId);
  if (view) {
    view.classList.add("is-active");

    if (viewId === "dashboard-view") loadDashboard();
    if (viewId === "students-view") loadStudents();
    if (viewId === "admin-users-view") loadUsers();
    if (viewId === "student-profile-view") loadStudentProfile();
  }
}

function logout() {
  fetch("/api/auth/logout", {
    method: "POST",
    headers: getAuthHeader(),
  });
  localStorage.removeItem("authToken");
  localStorage.removeItem("user");
  window.location.href = "/login.html";
}

/* ============ DASHBOARD ============ */

async function loadDashboard() {
  try {
    const res = await fetch("/api/stats", { headers: getAuthHeader() });
    if (!res.ok) throw new Error("Failed to load stats");

    const stats = await res.json();

    document.getElementById("stat-total").textContent = stats.total;
    document.getElementById("stat-active").textContent = stats.active;
    document.getElementById("stat-graduated").textContent = stats.graduated;
    document.getElementById("stat-inactive").textContent = stats.inactive;
    document.getElementById("stat-gpa").textContent = stats.avgGpa;

    const breakdownEl = document.getElementById("course-breakdown");
    const entries = Object.entries(stats.courseCounts).sort((a, b) => b[1] - a[1]);
    const max = entries.length ? Math.max(...entries.map((e) => e[1])) : 1;

    breakdownEl.innerHTML = entries
      .map(
        ([course, count]) => `
        <div class="breakdown-row">
          <span class="breakdown-name">${escapeHtml(course)}</span>
          <div class="breakdown-bar-track">
            <div class="breakdown-bar-fill" style="width:${(count / max) * 100}%"></div>
          </div>
          <span class="breakdown-count">${count}</span>
        </div>
      `
      )
      .join("") || `<p class="empty-state">No data available.</p>`;
  } catch (error) {
    console.error("Error loading dashboard:", error);
  }
}

/* ============ STUDENTS ============ */

async function loadStudents() {
  try {
    const res = await fetch(API, { headers: getAuthHeader() });
    if (!res.ok) throw new Error("Failed to load students");

    allStudents = await res.json();
    populateFilterOptions(allStudents);
    applyFilters();

    // Show add button only for admin/teacher
    const addBtn = document.getElementById("open-add-modal");
    if (currentUser.role === "admin" || currentUser.role === "teacher") {
      addBtn.style.display = "block";
      addBtn.addEventListener("click", openAddModal);
    }
  } catch (error) {
    console.error("Error loading students:", error);
  }
}

function populateFilterOptions(students) {
  fillSelectOnce("filter-course", uniqueValues(students, "course"));
  fillSelectOnce("filter-year", uniqueValues(students, "year"));
}

function fillSelectOnce(selectId, values) {
  const select = document.getElementById(selectId);
  const existing = new Set(Array.from(select.options).map((o) => o.value));
  values.forEach((v) => {
    if (!existing.has(v)) {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      select.appendChild(opt);
    }
  });
}

function uniqueValues(list, key) {
  return [...new Set(list.map((item) => item[key]).filter(Boolean))].sort();
}

async function applyFilters() {
  const params = new URLSearchParams();
  const search = document.getElementById("search-input").value.trim();
  const course = document.getElementById("filter-course").value;
  const year = document.getElementById("filter-year").value;
  const status = document.getElementById("filter-status").value;

  if (search) params.set("search", search);
  if (course) params.set("course", course);
  if (year) params.set("year", year);
  if (status) params.set("status", status);

  try {
    const res = await fetch(`${API}?${params.toString()}`, { headers: getAuthHeader() });
    if (!res.ok) throw new Error("Failed to filter students");

    const students = await res.json();
    renderStudents(students);
  } catch (error) {
    console.error("Error filtering:", error);
  }
}

let searchDebounce;
document.addEventListener("DOMContentLoaded", () => {
  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(applyFilters, 250);
    });
    document.getElementById("filter-course").addEventListener("change", applyFilters);
    document.getElementById("filter-year").addEventListener("change", applyFilters);
    document.getElementById("filter-status").addEventListener("change", applyFilters);
  }
});

function renderStudents(students) {
  const tbody = document.getElementById("students-tbody");
  const emptyState = document.getElementById("empty-state");

  if (students.length === 0) {
    tbody.innerHTML = "";
    emptyState.hidden = false;
    return;
  }
  emptyState.hidden = true;

  const canEdit = currentUser.role === "admin" || currentUser.role === "teacher";

  tbody.innerHTML = students
    .map((s) => {
      const actions = canEdit
        ? `
        <div class="row-actions">
          <button class="edit-btn" data-id="${s.id}">Edit</button>
          <button class="delete-btn" data-id="${s.id}" ${currentUser.role === "teacher" ? "disabled" : ""}>Delete</button>
        </div>
      `
        : "";

      return `
    <tr>
      <td class="cell-id">${escapeHtml(s.id)}</td>
      <td class="cell-name">${escapeHtml(s.firstName)} ${escapeHtml(s.lastName)}
        <span class="sub">${escapeHtml(s.phone || "—")}</span>
      </td>
      <td>${escapeHtml(s.email)}</td>
      <td>${escapeHtml(s.course)}</td>
      <td>${escapeHtml(s.year)}</td>
      <td class="cell-gpa">${Number(s.gpa).toFixed(1)}</td>
      <td><span class="badge badge-${s.status}">${escapeHtml(s.status)}</span></td>
      <td>${actions}</td>
    </tr>
  `;
    })
    .join("");

  tbody.querySelectorAll(".edit-btn").forEach((btn) =>
    btn.addEventListener("click", () => openEditModal(btn.dataset.id))
  );
  tbody.querySelectorAll(".delete-btn").forEach((btn) =>
    btn.addEventListener("click", () => openDeleteModal(btn.dataset.id))
  );
}

/* ============ ADD / EDIT MODAL ============ */

const modalBackdrop = document.getElementById("student-modal-backdrop");
const form = document.getElementById("student-form");
const formError = document.getElementById("form-error");

document.addEventListener("DOMContentLoaded", () => {
  const closeBtn = document.getElementById("close-modal");
  if (closeBtn) closeBtn.addEventListener("click", closeStudentModal);
  const cancelBtn = document.getElementById("cancel-form");
  if (cancelBtn) cancelBtn.addEventListener("click", closeStudentModal);
  if (form) form.addEventListener("submit", saveStudent);
});

function openAddModal() {
  document.getElementById("modal-title").textContent = "Add student";
  form.reset();
  document.getElementById("student-id").value = "";
  document.getElementById("f-enrollmentDate").value = new Date().toISOString().slice(0, 10);
  formError.hidden = true;
  modalBackdrop.hidden = false;
}

function openEditModal(id) {
  const student = allStudents.find((s) => s.id === id);
  if (!student) return;

  document.getElementById("modal-title").textContent = `Edit ${student.firstName} ${student.lastName}`;
  document.getElementById("student-id").value = student.id;
  document.getElementById("f-firstName").value = student.firstName;
  document.getElementById("f-lastName").value = student.lastName;
  document.getElementById("f-email").value = student.email;
  document.getElementById("f-phone").value = student.phone || "";
  document.getElementById("f-course").value = student.course;
  document.getElementById("f-year").value = student.year;
  document.getElementById("f-gpa").value = student.gpa;
  document.getElementById("f-status").value = student.status;
  document.getElementById("f-enrollmentDate").value = student.enrollmentDate;

  formError.hidden = true;
  modalBackdrop.hidden = false;
}

function closeStudentModal() {
  modalBackdrop.hidden = true;
}

async function saveStudent(e) {
  e.preventDefault();

  const id = document.getElementById("student-id").value;
  const payload = {
    firstName: document.getElementById("f-firstName").value.trim(),
    lastName: document.getElementById("f-lastName").value.trim(),
    email: document.getElementById("f-email").value.trim(),
    phone: document.getElementById("f-phone").value.trim(),
    course: document.getElementById("f-course").value.trim(),
    year: document.getElementById("f-year").value,
    gpa: document.getElementById("f-gpa").value,
    status: document.getElementById("f-status").value,
    enrollmentDate: document.getElementById("f-enrollmentDate").value,
  };

  const url = id ? `${API}/${id}` : API;
  const method = id ? "PUT" : "POST";

  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", ...getAuthHeader() },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      formError.textContent = data.error || "Something went wrong.";
      formError.hidden = false;
      return;
    }

    closeStudentModal();
    showToast(id ? "Student updated." : "Student added.");
    loadStudents();
  } catch (error) {
    formError.textContent = "Error saving student.";
    formError.hidden = false;
  }
}

/* ============ DELETE MODAL ============ */

const deleteBackdrop = document.getElementById("delete-modal-backdrop");

function openDeleteModal(id) {
  const student = allStudents.find((s) => s.id === id);
  deletingId = id;
  document.getElementById("delete-modal-text").textContent = student
    ? `Remove ${student.firstName} ${student.lastName}? This can't be undone.`
    : "This will permanently remove the record.";
  deleteBackdrop.hidden = false;
}

function closeDeleteModal() {
  deleteBackdrop.hidden = true;
  deletingId = null;
}

document.addEventListener("DOMContentLoaded", () => {
  const closeBtn = document.getElementById("close-delete-modal");
  if (closeBtn) closeBtn.addEventListener("click", closeDeleteModal);
  const cancelBtn = document.getElementById("cancel-delete");
  if (cancelBtn) cancelBtn.addEventListener("click", closeDeleteModal);
  const confirmBtn = document.getElementById("confirm-delete");
  if (confirmBtn)
    confirmBtn.addEventListener("click", async () => {
      if (!deletingId) return;
      try {
        await fetch(`${API}/${deletingId}`, { method: "DELETE", headers: getAuthHeader() });
        closeDeleteModal();
        showToast("Student removed.");
        loadStudents();
      } catch (error) {
        showToast("Error deleting student.", true);
      }
    });
});

/* ============ ADMIN: USERS MANAGEMENT ============ */

async function loadUsers() {
  try {
    const res = await fetch("/api/users", { headers: getAuthHeader() });
    if (!res.ok) throw new Error("Failed to load users");

    const users = await res.json();
    renderUsers(users);
  } catch (error) {
    console.error("Error loading users:", error);
  }
}

function renderUsers(users) {
  const tbody = document.getElementById("users-tbody");
  const emptyState = document.getElementById("empty-users-state");

  if (users.length === 0) {
    tbody.innerHTML = "";
    emptyState.hidden = false;
    return;
  }
  emptyState.hidden = true;

  tbody.innerHTML = users
    .map(
      (u) => `
    <tr>
      <td class="cell-id">${escapeHtml(u.id)}</td>
      <td>${escapeHtml(u.username)}</td>
      <td>${escapeHtml(u.fullName)}</td>
      <td>${escapeHtml(u.email)}</td>
      <td><span class="badge badge-${u.role}">${escapeHtml(u.role)}</span></td>
      <td>
        <button class="delete-user-btn" data-id="${u.id}" style="border: none; background: none; color: var(--brick); cursor: pointer; font-size: 12.5px; font-weight: 600;">Delete</button>
      </td>
    </tr>
  `
    )
    .join("");

  tbody.querySelectorAll(".delete-user-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this user?")) return;
      try {
        await fetch(`/api/users/${btn.dataset.id}`, { method: "DELETE", headers: getAuthHeader() });
        showToast("User deleted.");
        loadUsers();
      } catch (error) {
        showToast("Error deleting user.", true);
      }
    });
  });
}

/* ============ STUDENT: PROFILE ============ */

async function loadStudentProfile() {
  try {
    const res = await fetch(API, { headers: getAuthHeader() });
    if (!res.ok) throw new Error("Failed to load profile");

    const students = await res.json();
    if (students.length === 0) {
      document.getElementById("profile-name").textContent = "No profile data";
      return;
    }

    const student = students[0];
    document.getElementById("profile-name").textContent = `${student.firstName} ${student.lastName}`;
    document.getElementById("profile-email").textContent = student.email;
    document.getElementById("profile-gpa").textContent = Number(student.gpa).toFixed(2);
    document.getElementById("profile-status").textContent = student.status;

    // Load attendance
    try {
      const attRes = await fetch(`/api/attendance/${student.id}`, { headers: getAuthHeader() });
      const attendance = await attRes.json();

      const attList = document.getElementById("attendance-list");
      if (attendance.length === 0) {
        attList.innerHTML = "<p class='empty-state' style='margin: 0;'>No attendance records yet.</p>";
      } else {
        attList.innerHTML = attendance
          .map((a) => `<div style="padding: 8px 12px; background: var(--mist); border-radius: 6px; font-size: 13px;"><strong>${a.date}:</strong> ${a.status}</div>`)
          .join("");
      }
    } catch (error) {
      console.error("Error loading attendance:", error);
    }
  } catch (error) {
    console.error("Error loading profile:", error);
  }
}

/* ============ HELPERS ============ */

let toastTimeout;
function showToast(message, isError = false) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle("is-error", isError);
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => (toast.hidden = true), 2800);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Close modals when clicking backdrop
document.addEventListener("DOMContentLoaded", () => {
  [modalBackdrop, deleteBackdrop].forEach((backdrop) => {
    if (backdrop) {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    }
  });
});

/* ============ INIT ============ */

document.addEventListener("DOMContentLoaded", initAuth);