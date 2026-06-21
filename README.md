# Smart Study Planner

Smart Study Planner is a responsive full-stack web application for students who want a better way to organize study schedules, manage subjects, track completed sessions, and store old timetable versions.

## Features

- Student registration and login with secure password hashing
- Personalized timetable generation based on deadlines, priority, preferred study time, and difficulty
- Subject management with add, edit, complete, and delete actions
- Study session tracking for productivity monitoring
- Deadline reminder panel for upcoming work
- Saved timetable history so each student can review older plans

## Tech Stack

- Frontend: HTML, CSS, Vanilla JavaScript
- Backend: Node.js, Express
- Database: MySQL

## Project Structure

```text
smart study planner/
|-- db/
|   `-- schema.sql
|-- public/
|   |-- app.js
|   |-- index.html
|   `-- styles.css
|-- src/
|   |-- auth.js
|   |-- db.js
|   `-- timetable.js
|-- .env.example
|-- package.json
`-- server.js
```

## Setup

1. Create a MySQL database by running [`db/schema.sql`](C:\Users\ANUDEESH\OneDrive\Documents\smart study planner\db\schema.sql).
2. Copy `.env.example` to `.env` and update the database credentials.
3. Install dependencies:

```bash
npm install
```

4. Start the server:

```bash
npm start
```

5. Open [http://localhost:3000](http://localhost:3000).

## Main Workflows

- Register as a student and log in.
- Add subjects with deadlines, difficulty, and preferred study time.
- Generate a new timetable. Every generated plan is saved automatically to history.
- Log study sessions to keep a record of learning progress.
- Open any saved timetable from the history panel to review older schedules.

## Notes

- Authentication uses signed cookies and Node's built-in crypto APIs.
- If MySQL is not running yet, the server can still start, but API requests will fail until the database is available.
- This project was scaffolded as a full-stack upgrade from a frontend-only concept.
