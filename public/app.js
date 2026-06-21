const state = {
  student: null,
  subjects: [],
  reminders: [],
  history: [],
  activeHistoryId: null,
  latestTimetable: null
};

const elements = {
  heroSection: document.getElementById("heroSection"),
  dashboardSection: document.getElementById("dashboardSection"),
  toast: document.getElementById("toast"),
  authModalBackdrop: document.getElementById("authModalBackdrop"),
  authModalTitle: document.getElementById("authModalTitle"),
  authModalMessage: document.getElementById("authModalMessage"),
  authModalButton: document.getElementById("authModalButton"),
  authModalClose: document.getElementById("authModalClose"),
  loginForm: document.getElementById("loginForm"),
  registerForm: document.getElementById("registerForm"),
  logoutButton: document.getElementById("logoutButton"),
  generatePlanButton: document.getElementById("generatePlanButton"),
  planStartDate: document.getElementById("planStartDate"),
  subjectForm: document.getElementById("subjectForm"),
  cancelEditButton: document.getElementById("cancelEditButton"),
  timetableGrid: document.getElementById("timetableGrid"),
  timetableTitle: document.getElementById("timetableTitle"),
  historyList: document.getElementById("historyList"),
  subjectsList: document.getElementById("subjectsList"),
  remindersList: document.getElementById("remindersList"),
  welcomeTitle: document.getElementById("welcomeTitle"),
  welcomeText: document.getElementById("welcomeText"),
  totalSubjectsValue: document.getElementById("totalSubjectsValue"),
  completedSubjectsValue: document.getElementById("completedSubjectsValue"),
  savedPlansValue: document.getElementById("savedPlansValue"),
  completedSessionsValue: document.getElementById("completedSessionsValue"),
  subjectId: document.getElementById("subjectId"),
  subjectStatus: document.getElementById("subjectStatus"),
  subjectName: document.getElementById("subjectName"),
  weeklyHours: document.getElementById("weeklyHours"),
  deadline: document.getElementById("deadline"),
  priority: document.getElementById("priority"),
  preferredTime: document.getElementById("preferredTime"),
  difficulty: document.getElementById("difficulty"),
  subjectNotes: document.getElementById("subjectNotes")
};

async function apiFetch(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json() : null;

  if (!response.ok) {
    throw new Error(payload?.message || "Request failed.");
  }

  return payload;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.remove("hidden");

  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => {
    elements.toast.classList.add("hidden");
  }, 3000);
}

function showModal(title, message) {
  elements.authModalTitle.textContent = title;
  elements.authModalMessage.textContent = message;
  elements.authModalBackdrop.classList.remove("hidden");
}

function hideModal() {
  elements.authModalBackdrop.classList.add("hidden");
}

function parseDateOnly(dateString) {
  if (!dateString) {
    return null;
  }

  const [year, month, day] = String(dateString).split("-").map(Number);

  if (!year || !month || !day) {
    return null;
  }

  return new Date(year, month - 1, day);
}

function getDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTodayDateValue() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return getDateInputValue(today);
}

function addDays(dateString, days) {
  const baseDate = parseDateOnly(dateString);
  baseDate.setDate(baseDate.getDate() + days);
  return getDateInputValue(baseDate);
}

function normalizeDateValue(dateString) {
  return String(dateString || "").slice(0, 10);
}

function formatDate(dateString) {
  const localDate = parseDateOnly(normalizeDateValue(dateString));

  if (!localDate) {
    return dateString;
  }

  return localDate.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function priorityBadgeClass(priority) {
  if (priority === "High") {
    return "high";
  }

  if (priority === "Low") {
    return "low";
  }

  return "";
}

function toggleAuthView(isAuthenticated) {
  elements.heroSection.classList.toggle("hidden", isAuthenticated);
  elements.dashboardSection.classList.toggle("hidden", !isAuthenticated);
}

function clearSubjectForm() {
  elements.subjectId.value = "";
  elements.subjectStatus.value = "pending";
  elements.subjectForm.reset();
  elements.weeklyHours.value = "4";
  elements.priority.value = "Medium";
  elements.preferredTime.value = "Evening";
  elements.difficulty.value = "3";
  elements.deadline.value = addDays(getTodayDateValue(), 7);
  elements.cancelEditButton.classList.add("hidden");
}

function renderOverview(overview) {
  elements.totalSubjectsValue.textContent = overview.totalSubjects;
  elements.completedSubjectsValue.textContent = overview.completedSubjects;
  elements.savedPlansValue.textContent = overview.totalPlans;
  elements.completedSessionsValue.textContent = overview.completedSessions;
}

function buildProgressMap() {
  const progressMap = {};
  const entries = state.latestTimetable?.entries || [];

  entries.forEach((entry) => {
    const key = entry.subjectId || entry.subjectName;

    if (!progressMap[key]) {
      progressMap[key] = {
        total: 0,
        completed: 0
      };
    }

    progressMap[key].total += 1;
    progressMap[key].completed += entry.isCompleted ? 1 : 0;
  });

  return progressMap;
}

function renderSubjects() {
  if (!state.subjects.length) {
    elements.subjectsList.innerHTML = `<p class="empty-state">Start by adding your first subject.</p>`;
    return;
  }

  const progressMap = buildProgressMap();

  elements.subjectsList.innerHTML = state.subjects
    .map((subject) => {
      const progress = progressMap[subject.id] || progressMap[subject.name] || { total: 0, completed: 0 };
      const completionPercent = progress.total ? Math.round((progress.completed / progress.total) * 100) : 0;
      const isCompleted = progress.total > 0 && progress.completed === progress.total;

      return `
        <article class="subject-item">
          <div class="subject-meta">
            <div>
              <h4>${subject.name}</h4>
              <p>Deadline: ${formatDate(subject.deadline)}</p>
            </div>
            <span class="badge ${isCompleted ? "completed" : priorityBadgeClass(subject.priority)}">
              ${isCompleted ? "Completed" : subject.priority}
            </span>
          </div>
          <p>${subject.weeklyHours} hrs/week | ${subject.preferredTime} | Difficulty ${subject.difficulty}/5</p>
          <p>${subject.notes || "No notes added yet."}</p>
          <div class="subject-progress">
            <div class="progress-top">
              <span>${progress.completed}/${progress.total} sessions completed</span>
              <strong>${completionPercent}%</strong>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${completionPercent}%;"></div>
            </div>
          </div>
          <div class="subject-actions">
            <button class="text-button" type="button" data-edit-subject="${subject.id}">Edit</button>
            <button class="text-button danger" type="button" data-delete-subject="${subject.id}">Delete</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderReminders() {
  if (!state.reminders.length) {
    elements.remindersList.innerHTML = `<p class="empty-state">No upcoming deadlines yet.</p>`;
    return;
  }

  elements.remindersList.innerHTML = state.reminders
    .map(
      (reminder) => `
        <article class="reminder-card">
          <h4>${reminder.name}</h4>
          <p>${formatDate(reminder.deadline)} | ${reminder.daysLeft} day(s) left</p>
          <span class="badge ${priorityBadgeClass(reminder.priority)}">${reminder.priority} Priority</span>
        </article>
      `
    )
    .join("");
}

function renderHistory() {
  if (!state.history.length) {
    elements.historyList.innerHTML = `<p class="empty-state">Your old timetables will appear here.</p>`;
    return;
  }

  elements.historyList.innerHTML = state.history
    .map(
      (historyItem) => `
        <article class="history-card ${state.activeHistoryId === historyItem.id ? "active" : ""}" data-history-id="${historyItem.id}">
          <div class="history-top">
            <div>
              <h4>${historyItem.title}</h4>
              <p>${formatDate(historyItem.startDate)} - ${formatDate(historyItem.endDate)}</p>
            </div>
            <span class="badge">${historyItem.summary.totalSessions} sessions</span>
          </div>
          <p>${historyItem.summary.focusSubject} | ${Math.round(historyItem.summary.totalMinutes / 60)} study hrs planned</p>
        </article>
      `
    )
    .join("");
}

function renderTimetable() {
  const timetable = state.latestTimetable;

  if (!timetable || !timetable.entries?.length) {
    elements.timetableTitle.textContent = "Latest study plan";
    elements.timetableGrid.innerHTML = `<p class="empty-state">Generate a plan to see your timetable here.</p>`;
    return;
  }

  elements.timetableTitle.textContent = timetable.title;
  elements.timetableGrid.innerHTML = timetable.entries
    .map(
      (entry) => `
        <article class="timetable-card ${entry.isCompleted ? "completed" : ""}">
          <h4>
            <span>${entry.subjectName}</span>
            <span class="badge ${priorityBadgeClass(entry.priority)}">${entry.priority}</span>
          </h4>
          <p>${formatDate(entry.studyDate)} | ${entry.startTime.slice(0, 5)} - ${entry.endTime.slice(0, 5)}</p>
          <p>${entry.windowLabel}</p>
          <p>${entry.topic}</p>
          <p>Deadline: ${formatDate(entry.deadline)}</p>
          <button
            class="session-toggle ${entry.isCompleted ? "completed" : ""}"
            type="button"
            data-toggle-entry="${entry.id}"
            data-entry-completed="${entry.isCompleted ? "true" : "false"}"
          >
            ${entry.isCompleted ? "✓ Completed" : "✓ Mark Complete"}
          </button>
        </article>
      `
    )
    .join("");
}

async function loadDashboard(preferredHistoryId = null) {
  const [dashboard, subjects, reminders, history] = await Promise.all([
    apiFetch("/api/dashboard"),
    apiFetch("/api/subjects"),
    apiFetch("/api/reminders"),
    apiFetch("/api/timetables/history")
  ]);

  state.student = dashboard.student;
  state.subjects = subjects;
  state.reminders = reminders;
  state.history = history;

  const selectedHistoryId = preferredHistoryId || dashboard.latestTimetable?.id || history[0]?.id || null;
  let selectedTimetable = null;

  if (selectedHistoryId) {
    if (dashboard.latestTimetable?.id === selectedHistoryId) {
      selectedTimetable = dashboard.latestTimetable;
    } else {
      selectedTimetable = await apiFetch(`/api/timetables/history/${selectedHistoryId}`);
    }
  }

  state.activeHistoryId = selectedHistoryId;
  state.latestTimetable = selectedTimetable;

  elements.welcomeTitle.textContent = `Welcome, ${state.student.fullName}`;
  elements.welcomeText.textContent = selectedTimetable
    ? `Current plan runs from ${formatDate(selectedTimetable.startDate)} to ${formatDate(selectedTimetable.endDate)}.`
    : "Create a study plan and then complete timetable sessions directly from the cards.";

  renderOverview(dashboard.overview);
  renderSubjects();
  renderReminders();
  renderHistory();
  renderTimetable();
}

async function checkSession() {
  const session = await apiFetch("/api/auth/session");

  if (session.authenticated) {
    toggleAuthView(true);
    await loadDashboard();
  } else {
    toggleAuthView(false);
  }
}

async function handleAuthSubmit(event, mode) {
  event.preventDefault();

  const formData =
    mode === "login"
      ? {
          username: document.getElementById("loginUsername").value.trim(),
          password: document.getElementById("loginPassword").value
        }
      : {
          fullName: document.getElementById("registerName").value.trim(),
          username: document.getElementById("registerUsername").value.trim(),
          password: document.getElementById("registerPassword").value
        };

  const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";

  try {
    const result = await apiFetch(endpoint, {
      method: "POST",
      body: JSON.stringify(formData)
    });

    showToast(result.message);
    toggleAuthView(true);
    await loadDashboard();
    elements.loginForm.reset();
    elements.registerForm.reset();
  } catch (error) {
    if (mode === "login") {
      showModal("Login Failed", error.message || "Incorrect username or password.");
      return;
    }

    showToast(error.message);
  }
}

async function handleSubjectSubmit(event) {
  event.preventDefault();

  const payload = {
    name: elements.subjectName.value.trim(),
    weeklyHours: Number(elements.weeklyHours.value),
    deadline: elements.deadline.value,
    priority: elements.priority.value,
    preferredTime: elements.preferredTime.value,
    difficulty: Number(elements.difficulty.value),
    notes: elements.subjectNotes.value.trim(),
    status: elements.subjectStatus.value || "pending"
  };

  const subjectId = elements.subjectId.value;
  const request = subjectId
    ? apiFetch(`/api/subjects/${subjectId}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      })
    : apiFetch("/api/subjects", {
        method: "POST",
        body: JSON.stringify(payload)
      });

  const result = await request;
  showToast(result.message);
  clearSubjectForm();
  await loadDashboard(state.activeHistoryId);
}

async function handleSubjectActions(event) {
  const editId = event.target.getAttribute("data-edit-subject");
  const deleteId = event.target.getAttribute("data-delete-subject");

  if (editId) {
    const subject = state.subjects.find((item) => item.id === Number(editId));

    if (!subject) {
      return;
    }

    elements.subjectId.value = subject.id;
    elements.subjectName.value = subject.name;
    elements.weeklyHours.value = subject.weeklyHours;
    elements.deadline.value = normalizeDateValue(subject.deadline);
    elements.priority.value = subject.priority;
    elements.preferredTime.value = subject.preferredTime;
    elements.difficulty.value = subject.difficulty;
    elements.subjectStatus.value = subject.status;
    elements.subjectNotes.value = subject.notes || "";
    elements.cancelEditButton.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  if (deleteId) {
    await apiFetch(`/api/subjects/${deleteId}`, { method: "DELETE" });
    showToast("Subject deleted.");
    await loadDashboard(state.activeHistoryId);
  }
}

async function handleGeneratePlan() {
  const result = await apiFetch("/api/timetables/generate", {
    method: "POST",
    body: JSON.stringify({
      startDate: elements.planStartDate.value
    })
  });

  showToast(`New timetable generated from ${result.startDate} to ${result.endDate}.`);
  await loadDashboard(result.id);
}

async function handleToggleEntryCompletion(event) {
  const toggleButton = event.target.closest("[data-toggle-entry]");

  if (!toggleButton) {
    return;
  }

  const entryId = Number(toggleButton.getAttribute("data-toggle-entry"));
  const isCompleted = toggleButton.getAttribute("data-entry-completed") !== "true";

  const result = await apiFetch(`/api/timetable-entries/${entryId}/complete`, {
    method: "PATCH",
    body: JSON.stringify({ isCompleted })
  });

  showToast(result.message);
  await loadDashboard(state.activeHistoryId);
}

async function handleLogout() {
  await apiFetch("/api/auth/logout", { method: "POST" });
  state.student = null;
  state.subjects = [];
  state.history = [];
  state.latestTimetable = null;
  state.activeHistoryId = null;
  toggleAuthView(false);
  showModal("Logged Out", "You have been logged out successfully.");
}

function bindEvents() {
  document.querySelectorAll("[data-auth-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      const activeTab = button.getAttribute("data-auth-tab");

      document.querySelectorAll(".tab-button").forEach((tabButton) => {
        tabButton.classList.toggle("active", tabButton === button);
      });

      document.querySelectorAll(".auth-form").forEach((form) => {
        form.classList.toggle("active", form.id === `${activeTab}Form`);
      });
    });
  });

  elements.loginForm.addEventListener("submit", (event) => {
    handleAuthSubmit(event, "login").catch((error) => showToast(error.message));
  });

  elements.registerForm.addEventListener("submit", (event) => {
    handleAuthSubmit(event, "register").catch((error) => showToast(error.message));
  });

  elements.logoutButton.addEventListener("click", () => {
    handleLogout().catch((error) => showToast(error.message));
  });

  elements.subjectForm.addEventListener("submit", (event) => {
    handleSubjectSubmit(event).catch((error) => showToast(error.message));
  });

  elements.cancelEditButton.addEventListener("click", clearSubjectForm);

  elements.subjectsList.addEventListener("click", (event) => {
    handleSubjectActions(event).catch((error) => showToast(error.message));
  });

  elements.generatePlanButton.addEventListener("click", () => {
    handleGeneratePlan().catch((error) => showToast(error.message));
  });

  elements.historyList.addEventListener("click", (event) => {
    const historyCard = event.target.closest("[data-history-id]");

    if (!historyCard) {
      return;
    }

    loadDashboard(Number(historyCard.getAttribute("data-history-id"))).catch((error) => showToast(error.message));
  });

  elements.timetableGrid.addEventListener("click", (event) => {
    handleToggleEntryCompletion(event).catch((error) => showToast(error.message));
  });

  elements.authModalClose.addEventListener("click", hideModal);
  elements.authModalButton.addEventListener("click", hideModal);
  elements.authModalBackdrop.addEventListener("click", (event) => {
    if (event.target === elements.authModalBackdrop) {
      hideModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.authModalBackdrop.classList.contains("hidden")) {
      hideModal();
    }
  });
}

function setDefaultDates() {
  const today = getTodayDateValue();
  elements.planStartDate.value = today;
  elements.deadline.value = addDays(today, 7);
  elements.cancelEditButton.classList.add("hidden");
}

bindEvents();
setDefaultDates();
checkSession().catch((error) => showToast(error.message));
