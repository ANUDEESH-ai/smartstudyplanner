import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { pool, ensureDatabaseConnection } from "./src/db.js";
import {
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  createAuthCookie,
  createAuthToken,
  hashPassword,
  parseCookies,
  verifyAuthToken,
  verifyPassword
} from "./src/auth.js";
import { generateTimetable } from "./src/timetable.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const port = Number(process.env.PORT || 3000);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function parseJsonField(value, fallback = {}) {
  if (!value) {
    return fallback;
  }

  if (typeof value === "object") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTodayDateValue() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return formatLocalDate(today);
}

function sanitizeSubjectPayload(payload) {
  return {
    name: String(payload.name || "").trim(),
    weeklyHours: Number(payload.weeklyHours || 0),
    deadline: String(payload.deadline || "").trim(),
    priority: ["High", "Medium", "Low"].includes(payload.priority) ? payload.priority : "Medium",
    preferredTime: ["Morning", "Afternoon", "Evening"].includes(payload.preferredTime)
      ? payload.preferredTime
      : "Evening",
    difficulty: Math.min(5, Math.max(1, Number(payload.difficulty || 3))),
    status: ["pending", "completed"].includes(payload.status) ? payload.status : "pending",
    notes: String(payload.notes || "").trim()
  };
}

function normalizeDateInput(value) {
  const rawValue = String(value || "").trim();

  if (!rawValue) {
    return null;
  }

  const matchedDate = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!matchedDate) {
    return null;
  }

  const [, yearText, monthText, dayText] = matchedDate;
  const parsedDate = new Date(Number(yearText), Number(monthText) - 1, Number(dayText));

  if (
    parsedDate.getFullYear() !== Number(yearText) ||
    parsedDate.getMonth() !== Number(monthText) - 1 ||
    parsedDate.getDate() !== Number(dayText)
  ) {
    return null;
  }

  return formatLocalDate(parsedDate);
}

function validateSubject(subject) {
  if (!subject.name || subject.name.length < 2) {
    return "Subject name must be at least 2 characters.";
  }

  if (!subject.deadline) {
    return "Deadline is required.";
  }

  if (Number.isNaN(subject.weeklyHours) || subject.weeklyHours < 1 || subject.weeklyHours > 40) {
    return "Weekly study hours must be between 1 and 40.";
  }

  return null;
}

async function buildTimetableDetails(historyRecord) {
  const [entryRows] = await pool.query(
    `SELECT id, subject_id AS subjectId, study_date AS studyDate, start_time AS startTime, end_time AS endTime,
            duration_minutes AS durationMinutes, window_label AS windowLabel,
            subject_name AS subjectName, topic, deadline, priority,
            is_completed AS isCompleted, completed_at AS completedAt
     FROM timetable_entries
     WHERE history_id = ?
     ORDER BY study_date, start_time`,
    [historyRecord.id]
  );

  return {
    ...historyRecord,
    summary: parseJsonField(historyRecord.summary),
    entries: entryRows.map((entry) => ({
      ...entry,
      isCompleted: Boolean(entry.isCompleted)
    }))
  };
}

async function getAuthenticatedStudent(request) {
  const cookies = parseCookies(request.headers.cookie);
  const token = cookies[AUTH_COOKIE_NAME];
  const session = verifyAuthToken(token);

  if (!session) {
    return null;
  }

  const [rows] = await pool.query(
    "SELECT id, full_name AS fullName, username, created_at AS createdAt FROM students WHERE id = ? LIMIT 1",
    [session.userId]
  );

  return rows[0] || null;
}

async function requireAuth(request, response, next) {
  try {
    const student = await getAuthenticatedStudent(request);

    if (!student) {
      response.status(401).json({ message: "Please log in to continue." });
      return;
    }

    request.student = student;
    next();
  } catch (error) {
    next(error);
  }
}

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/auth/session", async (request, response, next) => {
  try {
    const student = await getAuthenticatedStudent(request);
    response.json({ authenticated: Boolean(student), student });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/register", async (request, response, next) => {
  try {
    const fullName = String(request.body.fullName || "").trim();
    const username = String(request.body.username || "").trim().toLowerCase();
    const password = String(request.body.password || "");

    if (!fullName || fullName.length < 2) {
      response.status(400).json({ message: "Full name must be at least 2 characters." });
      return;
    }

    if (!username || username.length < 3) {
      response.status(400).json({ message: "Username must be at least 3 characters." });
      return;
    }

    if (password.length < 6) {
      response.status(400).json({ message: "Password must be at least 6 characters." });
      return;
    }

    const passwordHash = await hashPassword(password);
    const [result] = await pool.query(
      "INSERT INTO students (full_name, username, password_hash) VALUES (?, ?, ?)",
      [fullName, username, passwordHash]
    );

    const token = createAuthToken(result.insertId);
    response.setHeader("Set-Cookie", createAuthCookie(token));
    response.status(201).json({
      message: "Account created successfully.",
      student: {
        id: result.insertId,
        fullName,
        username
      }
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      response.status(409).json({ message: "That username is already taken." });
      return;
    }

    next(error);
  }
});

app.post("/api/auth/login", async (request, response, next) => {
  try {
    const username = String(request.body.username || "").trim().toLowerCase();
    const password = String(request.body.password || "");

    const [rows] = await pool.query(
      "SELECT id, full_name AS fullName, username, password_hash AS passwordHash FROM students WHERE username = ? LIMIT 1",
      [username]
    );

    const student = rows[0];

    if (!student) {
      response.status(401).json({ message: "Invalid username or password." });
      return;
    }

    const isValidPassword = await verifyPassword(password, student.passwordHash);

    if (!isValidPassword) {
      response.status(401).json({ message: "Invalid username or password." });
      return;
    }

    const token = createAuthToken(student.id);
    response.setHeader("Set-Cookie", createAuthCookie(token));
    response.json({
      message: "Login successful.",
      student: {
        id: student.id,
        fullName: student.fullName,
        username: student.username
      }
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/logout", (_request, response) => {
  response.setHeader("Set-Cookie", clearAuthCookie());
  response.json({ message: "Logged out." });
});

app.get("/api/dashboard", requireAuth, async (request, response, next) => {
  try {
    const studentId = request.student.id;
    const [subjectRows] = await pool.query(
      "SELECT COUNT(*) AS totalSubjects, SUM(status = 'completed') AS completedSubjects FROM subjects WHERE student_id = ?",
      [studentId]
    );
    const [historyRows] = await pool.query(
      "SELECT COUNT(*) AS totalPlans FROM timetable_history WHERE student_id = ?",
      [studentId]
    );
    const [completionRows] = await pool.query(
      `SELECT COALESCE(SUM(te.is_completed = 1), 0) AS completedSessions
       FROM timetable_entries te
       INNER JOIN timetable_history th ON th.id = te.history_id
       WHERE th.student_id = ?`,
      [studentId]
    );
    const [reminderRows] = await pool.query(
      `SELECT COUNT(*) AS upcomingDeadlines
       FROM subjects
       WHERE student_id = ?
         AND status = 'pending'
         AND deadline BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)`,
      [studentId]
    );
    const [latestHistoryRows] = await pool.query(
      "SELECT id, title, start_date AS startDate, end_date AS endDate, summary, created_at AS createdAt FROM timetable_history WHERE student_id = ? ORDER BY created_at DESC LIMIT 1",
      [studentId]
    );

    let latestTimetable = null;
    if (latestHistoryRows[0]) {
      latestTimetable = await buildTimetableDetails(latestHistoryRows[0]);
    }

    response.json({
      student: request.student,
      overview: {
        totalSubjects: Number(subjectRows[0].totalSubjects || 0),
        completedSubjects: Number(subjectRows[0].completedSubjects || 0),
        totalPlans: Number(historyRows[0].totalPlans || 0),
        completedSessions: Number(completionRows[0].completedSessions || 0),
        upcomingDeadlines: Number(reminderRows[0].upcomingDeadlines || 0)
      },
      latestTimetable
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/subjects", requireAuth, async (request, response, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, weekly_hours AS weeklyHours, deadline, priority,
              preferred_time AS preferredTime, difficulty, status, notes,
              created_at AS createdAt, updated_at AS updatedAt
       FROM subjects
       WHERE student_id = ?
       ORDER BY deadline ASC, created_at DESC`,
      [request.student.id]
    );

    response.json(rows);
  } catch (error) {
    next(error);
  }
});

app.post("/api/subjects", requireAuth, async (request, response, next) => {
  try {
    const subject = sanitizeSubjectPayload(request.body);
    const validationMessage = validateSubject(subject);

    if (validationMessage) {
      response.status(400).json({ message: validationMessage });
      return;
    }

    const [result] = await pool.query(
      `INSERT INTO subjects
        (student_id, name, weekly_hours, deadline, priority, preferred_time, difficulty, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        request.student.id,
        subject.name,
        subject.weeklyHours,
        subject.deadline,
        subject.priority,
        subject.preferredTime,
        subject.difficulty,
        subject.status,
        subject.notes || null
      ]
    );

    response.status(201).json({ message: "Subject added.", id: result.insertId });
  } catch (error) {
    next(error);
  }
});

app.put("/api/subjects/:id", requireAuth, async (request, response, next) => {
  try {
    const subject = sanitizeSubjectPayload(request.body);
    const validationMessage = validateSubject(subject);

    if (validationMessage) {
      response.status(400).json({ message: validationMessage });
      return;
    }

    const [result] = await pool.query(
      `UPDATE subjects
       SET name = ?, weekly_hours = ?, deadline = ?, priority = ?, preferred_time = ?,
           difficulty = ?, status = ?, notes = ?
       WHERE id = ? AND student_id = ?`,
      [
        subject.name,
        subject.weeklyHours,
        subject.deadline,
        subject.priority,
        subject.preferredTime,
        subject.difficulty,
        subject.status,
        subject.notes || null,
        Number(request.params.id),
        request.student.id
      ]
    );

    if (!result.affectedRows) {
      response.status(404).json({ message: "Subject not found." });
      return;
    }

    response.json({ message: "Subject updated." });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/subjects/:id", requireAuth, async (request, response, next) => {
  try {
    const [result] = await pool.query("DELETE FROM subjects WHERE id = ? AND student_id = ?", [
      Number(request.params.id),
      request.student.id
    ]);

    if (!result.affectedRows) {
      response.status(404).json({ message: "Subject not found." });
      return;
    }

    response.json({ message: "Subject deleted." });
  } catch (error) {
    next(error);
  }
});

app.get("/api/reminders", requireAuth, async (request, response, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, deadline, priority, status,
              DATEDIFF(deadline, CURDATE()) AS daysLeft
       FROM subjects
       WHERE student_id = ?
         AND status = 'pending'
         AND deadline >= CURDATE()
       ORDER BY deadline ASC
       LIMIT 6`,
      [request.student.id]
    );

    response.json(rows);
  } catch (error) {
    next(error);
  }
});

app.post("/api/timetables/generate", requireAuth, async (request, response, next) => {
  try {
    const requestedStartDate = normalizeDateInput(request.body.startDate) || getTodayDateValue();
    const [subjects] = await pool.query(
      `SELECT id, name, weekly_hours AS weekly_hours, deadline, priority,
              preferred_time AS preferred_time, difficulty, notes
       FROM subjects
       WHERE student_id = ? AND status = 'pending'
       ORDER BY deadline ASC, priority DESC`,
      [request.student.id]
    );

    if (!subjects.length) {
      response.status(400).json({ message: "Add at least one pending subject before generating a timetable." });
      return;
    }

    const latestDeadline = subjects.reduce((latest, subject) => {
      return subject.deadline > latest ? subject.deadline : latest;
    }, requestedStartDate);

    if (requestedStartDate > latestDeadline) {
      response.status(400).json({ message: "The plan start date must be on or before your latest subject deadline." });
      return;
    }

    const plan = generateTimetable(subjects, {
      startDate: requestedStartDate,
      endDate: latestDeadline
    });

    if (!plan.entries.length) {
      response.status(400).json({ message: "No timetable could be generated with the current subjects." });
      return;
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const title = `${request.student.fullName}'s plan (${plan.startDate} to ${plan.endDate})`;
      const [historyResult] = await connection.query(
        "INSERT INTO timetable_history (student_id, title, start_date, end_date, summary) VALUES (?, ?, ?, ?, ?)",
        [request.student.id, title, plan.startDate, plan.endDate, JSON.stringify(plan.summary)]
      );

      for (const entry of plan.entries) {
        await connection.query(
          `INSERT INTO timetable_entries
            (history_id, subject_id, study_date, start_time, end_time, duration_minutes, window_label, subject_name, topic, deadline, priority)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            historyResult.insertId,
            entry.subjectId,
            entry.studyDate,
            entry.startTime,
            entry.endTime,
            entry.durationMinutes,
            entry.windowLabel,
            entry.subjectName,
            entry.topic,
            entry.deadline,
            entry.priority
          ]
        );
      }

      await connection.commit();

      response.status(201).json({
        id: historyResult.insertId,
        title,
        startDate: plan.startDate,
        endDate: plan.endDate,
        summary: plan.summary,
        entries: plan.entries
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    next(error);
  }
});

app.get("/api/timetables/history", requireAuth, async (request, response, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, title, start_date AS startDate, end_date AS endDate, summary, created_at AS createdAt
       FROM timetable_history
       WHERE student_id = ?
       ORDER BY created_at DESC`,
      [request.student.id]
    );

    response.json(rows.map((row) => ({ ...row, summary: parseJsonField(row.summary) })));
  } catch (error) {
    next(error);
  }
});

app.get("/api/timetables/history/:id", requireAuth, async (request, response, next) => {
  try {
    const [historyRows] = await pool.query(
      `SELECT id, title, start_date AS startDate, end_date AS endDate, summary, created_at AS createdAt
       FROM timetable_history
       WHERE id = ? AND student_id = ?
       LIMIT 1`,
      [Number(request.params.id), request.student.id]
    );

    if (!historyRows[0]) {
      response.status(404).json({ message: "Timetable history not found." });
      return;
    }

    response.json(await buildTimetableDetails(historyRows[0]));
  } catch (error) {
    next(error);
  }
});

app.patch("/api/timetable-entries/:id/complete", requireAuth, async (request, response, next) => {
  try {
    const entryId = Number(request.params.id);
    const isCompleted = Boolean(request.body.isCompleted);
    const [entryRows] = await pool.query(
      `SELECT te.id, te.history_id AS historyId, te.subject_id AS subjectId
       FROM timetable_entries te
       INNER JOIN timetable_history th ON th.id = te.history_id
       WHERE te.id = ? AND th.student_id = ?
       LIMIT 1`,
      [entryId, request.student.id]
    );

    const entry = entryRows[0];

    if (!entry) {
      response.status(404).json({ message: "Timetable entry not found." });
      return;
    }

    await pool.query(
      `UPDATE timetable_entries
       SET is_completed = ?, completed_at = ?
       WHERE id = ?`,
      [isCompleted ? 1 : 0, isCompleted ? new Date() : null, entryId]
    );

    if (entry.subjectId) {
      const [subjectProgressRows] = await pool.query(
        `SELECT COUNT(*) AS totalBlocks, COALESCE(SUM(is_completed = 1), 0) AS completedBlocks
         FROM timetable_entries
         WHERE history_id = ? AND subject_id = ?`,
        [entry.historyId, entry.subjectId]
      );

      const subjectProgress = subjectProgressRows[0];
      const nextStatus =
        Number(subjectProgress.totalBlocks) > 0 &&
        Number(subjectProgress.totalBlocks) === Number(subjectProgress.completedBlocks)
          ? "completed"
          : "pending";

      await pool.query("UPDATE subjects SET status = ? WHERE id = ? AND student_id = ?", [
        nextStatus,
        entry.subjectId,
        request.student.id
      ]);
    }

    response.json({ message: isCompleted ? "Session marked complete." : "Session marked pending." });
  } catch (error) {
    next(error);
  }
});

app.get(/^(?!\/api).*/, (_request, response) => {
  response.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((error, _request, response, _next) => {
  console.error(error);
  response.status(500).json({
    message: "Something went wrong while processing your request."
  });
});

app.listen(port, async () => {
  try {
    await ensureDatabaseConnection();
    console.log(`Smart Study Planner is running on http://localhost:${port}`);
  } catch (error) {
    console.warn("Server started, but the MySQL database connection is not ready yet.");
    console.warn(error.message);
    console.log(`Smart Study Planner is running on http://localhost:${port}`);
  }
});
