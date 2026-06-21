import "dotenv/config";
import mysql from "mysql2/promise";

export const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "smart_study_planner",
  dateStrings: true,
  connectionLimit: 10,
  waitForConnections: true,
  queueLimit: 0
});

export async function ensureDatabaseConnection() {
  const connection = await pool.getConnection();

  try {
    await connection.ping();
    const [tables] = await connection.query(
      `SELECT COUNT(*) AS total
       FROM information_schema.tables
       WHERE table_schema = DATABASE()
         AND table_name = 'timetable_entries'`
    );

    if (!Number(tables[0]?.total || 0)) {
      return;
    }

    const [columns] = await connection.query(
      `SELECT column_name AS columnName
       FROM information_schema.columns
       WHERE table_schema = DATABASE()
         AND table_name = 'timetable_entries'`
    );

    const existingColumns = new Set(columns.map((column) => column.columnName));

    if (!existingColumns.has("subject_id")) {
      await connection.query("ALTER TABLE timetable_entries ADD COLUMN subject_id INT NULL AFTER history_id");
    }

    if (!existingColumns.has("is_completed")) {
      await connection.query(
        "ALTER TABLE timetable_entries ADD COLUMN is_completed TINYINT(1) NOT NULL DEFAULT 0 AFTER priority"
      );
    }

    if (!existingColumns.has("completed_at")) {
      await connection.query(
        "ALTER TABLE timetable_entries ADD COLUMN completed_at TIMESTAMP NULL DEFAULT NULL AFTER is_completed"
      );
    }
  } finally {
    connection.release();
  }
}
