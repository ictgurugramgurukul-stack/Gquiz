"""
Gurukul Quiz — accounts service.

A small self-contained Flask app that provides:
  - a shared "student universal account" (one email/password the whole
    school uses to start a quiz), managed by an admin
  - a private admin account per teacher, with a one-time first-run
    setup screen the very first time the app is used

Run it with:
    pip install -r requirements.txt
    python app.py
Then open http://localhost:5000
"""

from __future__ import annotations

import os
import re
import sqlite3
from datetime import datetime
from pathlib import Path

from flask import Flask, g, jsonify, render_template, request, session
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "gurukul.db"
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-only-change-me")
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"


# --------------------------------------------------------------------------
# Database helpers
# --------------------------------------------------------------------------

def get_db() -> sqlite3.Connection:
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_exc: BaseException | None) -> None:
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db() -> None:
    first_run = not DB_PATH.exists()
    db = sqlite3.connect(DB_PATH)
    db.executescript(
        """
        CREATE TABLE IF NOT EXISTS admins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS quizzes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            num_teams INTEGER NOT NULL,
            num_questions INTEGER NOT NULL,
            current_question INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'draft',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS quiz_teams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
            position INTEGER NOT NULL,
            name TEXT NOT NULL,
            score INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS quiz_questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
            position INTEGER NOT NULL,
            question_text TEXT NOT NULL DEFAULT '',
            answer_text TEXT NOT NULL DEFAULT '',
            points INTEGER NOT NULL DEFAULT 10
        );
        """
    )
    if first_run:
        db.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            ("student_email", "ggm@gurukul.org"),
        )
        db.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            ("student_password", "gurukul2026"),
        )
    db.commit()
    db.close()


def get_setting(key: str, default: str = "") -> str:
    row = get_db().execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def set_setting(key: str, value: str) -> None:
    db = get_db()
    db.execute(
        "INSERT INTO settings (key, value) VALUES (?, ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (key, value),
    )
    db.commit()


def admin_count() -> int:
    return get_db().execute("SELECT COUNT(*) AS n FROM admins").fetchone()["n"]


def current_admin() -> sqlite3.Row | None:
    admin_id = session.get("admin_id")
    if not admin_id:
        return None
    return get_db().execute("SELECT id, email FROM admins WHERE id = ?", (admin_id,)).fetchone()


def require_admin():
    admin = current_admin()
    if not admin:
        return None, (jsonify(error="Not signed in."), 401)
    return admin, None


# --------------------------------------------------------------------------
# Page routes (server-rendered HTML shells; JS does the API calls)
# --------------------------------------------------------------------------

@app.get("/")
def page_index():
    return render_template("index.html")


@app.get("/student-login")
def page_student_login():
    return render_template("student_login.html", student_email=get_setting("student_email"))


@app.get("/student")
def page_student_dashboard():
    return render_template("student_dashboard.html")


@app.get("/admin-login")
def page_admin_login():
    return render_template("admin_login.html")


@app.get("/admin")
def page_admin_dashboard():
    return render_template("admin_dashboard.html")


@app.get("/admin/quizzes/<int:quiz_id>")
def page_quiz_setup(quiz_id: int):
    return render_template("quiz_setup.html", quiz_id=quiz_id)


@app.get("/admin/quizzes/<int:quiz_id>/host")
def page_quiz_host(quiz_id: int):
    return render_template("quiz_host.html", quiz_id=quiz_id)


# --------------------------------------------------------------------------
# Student API — shared universal login
# --------------------------------------------------------------------------

@app.post("/api/student/login")
def api_student_login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    real_email = get_setting("student_email").strip().lower()
    real_password = get_setting("student_password")

    ok = bool(email) and bool(password) and email == real_email and password == real_password
    return jsonify(ok=ok)


# --------------------------------------------------------------------------
# Admin API
# --------------------------------------------------------------------------

@app.get("/api/admin/exists")
def api_admin_exists():
    return jsonify(exists=admin_count() > 0)


@app.post("/api/admin/register")
def api_admin_register():
    if admin_count() > 0:
        return jsonify(error="An administrator already exists. Please sign in instead."), 409

    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not EMAIL_RE.match(email):
        return jsonify(error="Please enter a valid email address."), 400
    if len(password) < 8:
        return jsonify(error="Password must be at least 8 characters."), 400

    db = get_db()
    try:
        cur = db.execute(
            "INSERT INTO admins (email, password_hash, created_at) VALUES (?, ?, ?)",
            (email, generate_password_hash(password), datetime.utcnow().isoformat()),
        )
        db.commit()
    except sqlite3.IntegrityError:
        return jsonify(error="An administrator already exists. Please sign in instead."), 409

    session["admin_id"] = cur.lastrowid
    return jsonify(ok=True, email=email)


@app.post("/api/admin/login")
def api_admin_login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    row = get_db().execute(
        "SELECT id, password_hash FROM admins WHERE email = ?", (email,)
    ).fetchone()

    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify(error="Wrong email or password."), 401

    session["admin_id"] = row["id"]
    return jsonify(ok=True, email=email)


@app.post("/api/admin/logout")
def api_admin_logout():
    session.pop("admin_id", None)
    return jsonify(ok=True)


@app.get("/api/admin/me")
def api_admin_me():
    admin, err = require_admin()
    if err:
        return err
    return jsonify(email=admin["email"])


@app.get("/api/admin/student-credentials")
def api_get_student_credentials():
    _admin, err = require_admin()
    if err:
        return err
    return jsonify(
        email=get_setting("student_email"),
        password=get_setting("student_password"),
    )


@app.post("/api/admin/student-credentials")
def api_set_student_credentials():
    _admin, err = require_admin()
    if err:
        return err

    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip()
    password = data.get("password") or ""

    if email and not EMAIL_RE.match(email):
        return jsonify(error="Please enter a valid email address."), 400
    if len(password) < 4:
        return jsonify(error="Password must be at least 4 characters."), 400

    if email:
        set_setting("student_email", email)
    set_setting("student_password", password)
    return jsonify(ok=True)


# --------------------------------------------------------------------------
# Admin API — quizzes (admin-hosted, team-based)
# --------------------------------------------------------------------------

def serialize_quiz(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "numTeams": row["num_teams"],
        "numQuestions": row["num_questions"],
        "currentQuestion": row["current_question"],
        "status": row["status"],
        "createdAt": row["created_at"],
    }


def get_quiz_or_404(quiz_id: int) -> sqlite3.Row | None:
    return get_db().execute("SELECT * FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()


@app.get("/api/admin/quizzes")
def api_list_quizzes():
    _admin, err = require_admin()
    if err:
        return err
    rows = get_db().execute("SELECT * FROM quizzes ORDER BY created_at DESC").fetchall()
    return jsonify(quizzes=[serialize_quiz(r) for r in rows])


@app.post("/api/admin/quizzes")
def api_create_quiz():
    _admin, err = require_admin()
    if err:
        return err

    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    try:
        num_teams = int(data.get("numTeams"))
        num_questions = int(data.get("numQuestions"))
    except (TypeError, ValueError):
        return jsonify(error="Number of teams and questions must be numbers."), 400

    if not name:
        return jsonify(error="Please enter a quiz name."), 400
    if not (1 <= num_teams <= 20):
        return jsonify(error="Number of teams must be between 1 and 20."), 400
    if not (1 <= num_questions <= 100):
        return jsonify(error="Number of questions must be between 1 and 100."), 400

    db = get_db()
    cur = db.execute(
        "INSERT INTO quizzes (name, num_teams, num_questions, current_question, status, created_at) "
        "VALUES (?, ?, ?, 0, 'draft', ?)",
        (name, num_teams, num_questions, datetime.utcnow().isoformat()),
    )
    quiz_id = cur.lastrowid

    for i in range(1, num_teams + 1):
        db.execute(
            "INSERT INTO quiz_teams (quiz_id, position, name, score) VALUES (?, ?, ?, 0)",
            (quiz_id, i, f"Team {i}"),
        )
    for i in range(1, num_questions + 1):
        db.execute(
            "INSERT INTO quiz_questions (quiz_id, position, question_text, answer_text, points) "
            "VALUES (?, ?, '', '', 10)",
            (quiz_id, i),
        )
    db.commit()

    quiz = get_quiz_or_404(quiz_id)
    return jsonify(quiz=serialize_quiz(quiz))


@app.get("/api/admin/quizzes/<int:quiz_id>")
def api_get_quiz(quiz_id: int):
    _admin, err = require_admin()
    if err:
        return err
    quiz = get_quiz_or_404(quiz_id)
    if not quiz:
        return jsonify(error="Quiz not found."), 404

    db = get_db()
    teams = db.execute(
        "SELECT * FROM quiz_teams WHERE quiz_id = ? ORDER BY position", (quiz_id,)
    ).fetchall()
    questions = db.execute(
        "SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY position", (quiz_id,)
    ).fetchall()

    return jsonify(
        quiz=serialize_quiz(quiz),
        teams=[
            {"id": t["id"], "position": t["position"], "name": t["name"], "score": t["score"]}
            for t in teams
        ],
        questions=[
            {
                "id": q["id"],
                "position": q["position"],
                "questionText": q["question_text"],
                "answerText": q["answer_text"],
                "points": q["points"],
            }
            for q in questions
        ],
    )


@app.put("/api/admin/quizzes/<int:quiz_id>")
def api_update_quiz(quiz_id: int):
    _admin, err = require_admin()
    if err:
        return err
    if not get_quiz_or_404(quiz_id):
        return jsonify(error="Quiz not found."), 404

    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify(error="Please enter a quiz name."), 400

    get_db().execute("UPDATE quizzes SET name = ? WHERE id = ?", (name, quiz_id))
    get_db().commit()
    return jsonify(ok=True)


@app.delete("/api/admin/quizzes/<int:quiz_id>")
def api_delete_quiz(quiz_id: int):
    _admin, err = require_admin()
    if err:
        return err
    db = get_db()
    db.execute("DELETE FROM quizzes WHERE id = ?", (quiz_id,))
    db.commit()
    return jsonify(ok=True)


@app.put("/api/admin/quizzes/<int:quiz_id>/questions/<int:question_id>")
def api_update_question(quiz_id: int, question_id: int):
    _admin, err = require_admin()
    if err:
        return err

    data = request.get_json(silent=True) or {}
    question_text = (data.get("questionText") or "").strip()
    answer_text = (data.get("answerText") or "").strip()
    try:
        points = int(data.get("points", 10))
    except (TypeError, ValueError):
        points = 10

    db = get_db()
    cur = db.execute(
        "UPDATE quiz_questions SET question_text = ?, answer_text = ?, points = ? "
        "WHERE id = ? AND quiz_id = ?",
        (question_text, answer_text, points, question_id, quiz_id),
    )
    db.commit()
    if cur.rowcount == 0:
        return jsonify(error="Question not found."), 404
    return jsonify(ok=True)


@app.put("/api/admin/quizzes/<int:quiz_id>/teams/<int:team_id>")
def api_update_team(quiz_id: int, team_id: int):
    _admin, err = require_admin()
    if err:
        return err

    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify(error="Team name can't be empty."), 400

    db = get_db()
    cur = db.execute(
        "UPDATE quiz_teams SET name = ? WHERE id = ? AND quiz_id = ?",
        (name, team_id, quiz_id),
    )
    db.commit()
    if cur.rowcount == 0:
        return jsonify(error="Team not found."), 404
    return jsonify(ok=True)


@app.post("/api/admin/quizzes/<int:quiz_id>/teams/<int:team_id>/award")
def api_award_team(quiz_id: int, team_id: int):
    _admin, err = require_admin()
    if err:
        return err

    data = request.get_json(silent=True) or {}
    try:
        delta = int(data.get("delta", 0))
    except (TypeError, ValueError):
        delta = 0

    db = get_db()
    row = db.execute(
        "SELECT score FROM quiz_teams WHERE id = ? AND quiz_id = ?", (team_id, quiz_id)
    ).fetchone()
    if not row:
        return jsonify(error="Team not found."), 404

    new_score = row["score"] + delta
    db.execute("UPDATE quiz_teams SET score = ? WHERE id = ?", (new_score, team_id))
    db.commit()
    return jsonify(ok=True, score=new_score)


@app.post("/api/admin/quizzes/<int:quiz_id>/start")
def api_start_quiz(quiz_id: int):
    _admin, err = require_admin()
    if err:
        return err
    db = get_db()
    cur = db.execute(
        "UPDATE quizzes SET status = 'live', current_question = 0 WHERE id = ?", (quiz_id,)
    )
    db.commit()
    if cur.rowcount == 0:
        return jsonify(error="Quiz not found."), 404
    return jsonify(ok=True)


@app.post("/api/admin/quizzes/<int:quiz_id>/advance")
def api_advance_quiz(quiz_id: int):
    _admin, err = require_admin()
    if err:
        return err

    data = request.get_json(silent=True) or {}
    direction = data.get("direction", "next")

    quiz = get_quiz_or_404(quiz_id)
    if not quiz:
        return jsonify(error="Quiz not found."), 404

    current = quiz["current_question"]
    last_index = quiz["num_questions"] - 1

    if direction == "next":
        new_index = min(current + 1, last_index)
        new_status = "finished" if current >= last_index else "live"
    else:
        new_index = max(current - 1, 0)
        new_status = "live"

    db = get_db()
    db.execute(
        "UPDATE quizzes SET current_question = ?, status = ? WHERE id = ?",
        (new_index, new_status, quiz_id),
    )
    db.commit()
    return jsonify(ok=True, currentQuestion=new_index, status=new_status)


@app.post("/api/admin/quizzes/<int:quiz_id>/reset")
def api_reset_quiz(quiz_id: int):
    _admin, err = require_admin()
    if err:
        return err
    db = get_db()
    if not get_quiz_or_404(quiz_id):
        return jsonify(error="Quiz not found."), 404
    db.execute(
        "UPDATE quizzes SET status = 'draft', current_question = 0 WHERE id = ?", (quiz_id,)
    )
    db.execute("UPDATE quiz_teams SET score = 0 WHERE quiz_id = ?", (quiz_id,))
    db.commit()
    return jsonify(ok=True)


if __name__ == "__main__":
    init_db()
    app.run(debug=True, port=5000)
else:
    # Also initialise when imported by a WSGI server (e.g. gunicorn).
    init_db()
