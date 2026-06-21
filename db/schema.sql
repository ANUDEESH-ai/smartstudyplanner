CREATE DATABASE IF NOT EXISTS smart_study_planner;
USE smart_study_planner;

CREATE TABLE IF NOT EXISTS students (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  weekly_hours INT NOT NULL DEFAULT 4,
  deadline DATE NOT NULL,
  priority ENUM('High', 'Medium', 'Low') NOT NULL DEFAULT 'Medium',
  preferred_time ENUM('Morning', 'Afternoon', 'Evening') NOT NULL DEFAULT 'Evening',
  difficulty TINYINT NOT NULL DEFAULT 3,
  status ENUM('pending', 'completed') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_subject_student
    FOREIGN KEY (student_id) REFERENCES students(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS timetable_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  title VARCHAR(160) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  summary JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_history_student
    FOREIGN KEY (student_id) REFERENCES students(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS timetable_entries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  history_id INT NOT NULL,
  subject_id INT NULL,
  study_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  duration_minutes INT NOT NULL,
  window_label VARCHAR(60) NOT NULL,
  subject_name VARCHAR(120) NOT NULL,
  topic VARCHAR(255) NOT NULL,
  deadline DATE NOT NULL,
  priority ENUM('High', 'Medium', 'Low') NOT NULL,
  is_completed TINYINT(1) NOT NULL DEFAULT 0,
  completed_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_entry_history
    FOREIGN KEY (history_id) REFERENCES timetable_history(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_entry_subject
    FOREIGN KEY (subject_id) REFERENCES subjects(id)
    ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS study_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  subject_id INT NULL,
  session_date DATE NOT NULL,
  minutes_spent INT NOT NULL,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_session_student
    FOREIGN KEY (student_id) REFERENCES students(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_session_subject
    FOREIGN KEY (subject_id) REFERENCES subjects(id)
    ON DELETE SET NULL
);
