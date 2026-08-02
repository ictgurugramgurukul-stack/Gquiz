# Gurukul Quiz — Accounts (Flask + HTML/CSS/JS)

A self-contained Python/Flask rebuild of the account system: a private admin
account (created once, on first run) and a shared **student universal
account** that the admin can manage. Plain HTML/CSS/JS on the frontend, no
build step, no framework — just Flask + SQLite.

## Run it

```bash
pip install -r requirements.txt
python app.py
```

Then open **http://localhost:5000**.

- `gurukul.db` (SQLite) is created automatically on first run, seeded with
  the default student login: `ggm@gurukul.org` / `gurukul2026`.
- Visit **/admin-login** — since no admin exists yet, it shows a one-time
  "create the admin account" form. After that, it's a normal sign-in form.
- Visit **/admin** to view or change the student universal account's email
  and password.
- Visit **/student-login** to try the shared student login, then enter a
  name and class to reach the (placeholder) student dashboard.
- On **/admin**, use the **Quizzes** panel to create a quiz: give it a name
  and set how many teams and how many questions it has. You're taken to an
  edit screen to rename teams and fill in each question, an answer/notes
  field (visible only to you), and a point value. Then hit **Host quiz** to
  run it live: it steps through questions one at a time, lets you reveal the
  answer, and gives each team +/- buttons to award points as you judge their
  answers.

## What's here

```
app.py                     Flask app: routes + JSON API + SQLite
requirements.txt
templates/                 Jinja HTML templates (server-rendered shells)
static/css/style.css       Design system (saffron/maroon/teal, Fraunces + Inter)
static/js/                 main.js (toast + fetch helper) + one file per page
```

## Notes

- Admin passwords are hashed with Werkzeug's `generate_password_hash` /
  `check_password_hash` — never stored in plain text.
- The student password is stored in plain text on purpose: it's a shared
  credential the admin needs to be able to read back and hand out to
  teachers/students, the same way the original app worked.
- Sessions use Flask's signed cookie sessions. Set a real `SECRET_KEY`
  environment variable before deploying anywhere beyond your own machine.
- Quizzes are admin-hosted and team-based: `quizzes`, `quiz_teams`, and
  `quiz_questions` tables hold the setup, and the host screen at
  `/admin/quizzes/<id>/host` is meant to be shown on a projector while the
  admin runs the game and taps +/- to score each team's answers manually
  (there's no auto-grading — it's built for open/verbal answers, not
  multiple choice). The student dashboard is still a placeholder for a
  self-serve, per-student quiz experience if you want to add one later.
