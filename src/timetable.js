const DAILY_WINDOWS = [
  { label: "Morning Focus", preferredTime: "Morning", startTime: "06:30:00", endTime: "08:00:00", minutes: 90 },
  { label: "Afternoon Deep Work", preferredTime: "Afternoon", startTime: "16:30:00", endTime: "18:00:00", minutes: 90 },
  { label: "Evening Revision", preferredTime: "Evening", startTime: "19:30:00", endTime: "21:00:00", minutes: 90 }
];

const PRIORITY_SCORE = {
  High: 3,
  Medium: 2,
  Low: 1
};

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function normalizeDate(value) {
  if (!value) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  }

  if (value instanceof Date) {
    const normalizedFromDate = new Date(value);
    normalizedFromDate.setHours(0, 0, 0, 0);
    return normalizedFromDate;
  }

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  const normalizedDate = new Date(value);
  normalizedDate.setHours(0, 0, 0, 0);
  return normalizedDate;
}

function getDaysUntil(deadline, referenceDate) {
  const today = normalizeDate(referenceDate);
  const dueDate = new Date(deadline);
  dueDate.setHours(0, 0, 0, 0);

  return Math.max(0, Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24)));
}

function buildSubjectProfile(subject, referenceDate) {
  const daysUntilDeadline = getDaysUntil(subject.deadline, referenceDate);
  const urgencyBonus = daysUntilDeadline <= 2 ? 3 : daysUntilDeadline <= 5 ? 2 : daysUntilDeadline <= 10 ? 1 : 0;
  const weeklyHours = Number(subject.weekly_hours || 1);
  const difficulty = Number(subject.difficulty || 3);
  const priority = PRIORITY_SCORE[subject.priority] || 1;
  const totalSessions = Math.max(
    1,
    Math.min(10, Math.round(weeklyHours / 2) + urgencyBonus + Math.max(0, difficulty - 2))
  );

  return {
    ...subject,
    weeklyHours,
    difficulty,
    priorityScore: priority,
    urgencyBonus,
    daysUntilDeadline,
    sessionsRemaining: totalSessions,
    totalSessions,
    score: priority * 3 + urgencyBonus * 2 + difficulty + weeklyHours
  };
}

function buildTopic(subject) {
  const noteText = subject.notes ? ` - ${subject.notes}` : "";
  return `${subject.name} revision${noteText}`;
}

export function generateTimetable(subjects, options = {}) {
  const startDate = normalizeDate(options.startDate);
  const explicitEndDate = options.endDate ? normalizeDate(options.endDate) : null;
  const latestDeadline = subjects.reduce((latest, subject) => {
    const subjectDeadline = normalizeDate(subject.deadline);
    return subjectDeadline > latest ? subjectDeadline : latest;
  }, startDate);
  const finalEndDate = explicitEndDate && explicitEndDate >= startDate ? explicitEndDate : latestDeadline;
  const totalDays = Math.max(
    1,
    Math.min(60, Math.floor((finalEndDate - startDate) / (1000 * 60 * 60 * 24)) + 1)
  );
  const subjectProfiles = subjects.map((subject) => buildSubjectProfile(subject, startDate));
  const timetableEntries = [];

  for (let dayOffset = 0; dayOffset < totalDays; dayOffset += 1) {
    const currentDate = addDays(startDate, dayOffset);
    const currentDateText = formatDate(currentDate);
    const scheduledToday = new Set();

    for (const window of DAILY_WINDOWS) {
      const candidates = subjectProfiles
        .filter((subject) => subject.sessionsRemaining > 0)
        .filter((subject) => !scheduledToday.has(subject.id))
        .sort((left, right) => {
          const leftPreference = left.preferred_time === window.preferredTime ? 2 : 0;
          const rightPreference = right.preferred_time === window.preferredTime ? 2 : 0;
          return right.score + rightPreference - (left.score + leftPreference);
        });

      const candidate = candidates[0];

      if (!candidate) {
        continue;
      }

      if (candidate.deadline && currentDateText > candidate.deadline) {
        continue;
      }

      timetableEntries.push({
        studyDate: currentDateText,
        startTime: window.startTime,
        endTime: window.endTime,
        durationMinutes: window.minutes,
        windowLabel: window.label,
        subjectId: candidate.id,
        subjectName: candidate.name,
        topic: buildTopic(candidate),
        deadline: candidate.deadline,
        priority: candidate.priority
      });

      candidate.sessionsRemaining -= 1;
      scheduledToday.add(candidate.id);
    }
  }

  const totalMinutes = timetableEntries.reduce((sum, entry) => sum + entry.durationMinutes, 0);
  const focusMap = timetableEntries.reduce((accumulator, entry) => {
    accumulator[entry.subjectName] = (accumulator[entry.subjectName] || 0) + 1;
    return accumulator;
  }, {});

  const focusSubject = Object.entries(focusMap).sort((left, right) => right[1] - left[1])[0]?.[0] || "Balanced Plan";

  return {
    startDate: formatDate(startDate),
    endDate: formatDate(finalEndDate),
    entries: timetableEntries,
    summary: {
      totalSessions: timetableEntries.length,
      totalMinutes,
      focusSubject,
      generatedForSubjects: subjects.length,
      totalDays
    }
  };
}
