# GradeAI — Project Architecture & Implementation Guide

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Project Folder Structure](#3-project-folder-structure)
4. [Database Architecture](#4-database-architecture)
5. [Backend Architecture](#5-backend-architecture)
6. [Frontend Architecture](#6-frontend-architecture)
7. [Complete Application Flow](#7-complete-application-flow)
8. [Answer Evaluation Pipeline](#8-answer-evaluation-pipeline)
9. [Grading System](#9-grading-system)
10. [API Reference](#10-api-reference)

---

## 1. Project Overview

**GradeAI** is an AI-powered exam evaluation system built for teachers. A teacher uploads a reference answer key (PDF or image), then uploads scanned student answer sheets. The system uses Google Gemini AI to:

- Extract text from scanned documents (OCR)
- Break the answer key into semantic chunks and store them as vector embeddings
- Match each student answer against the answer key using vector similarity search (RAG)
- Generate marks, feedback, and reasoning per question using Gemini
- Assign a final letter grade (S / A / B / C / D / E / F)
- Produce a downloadable PDF report

---

## 2. Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Backend Framework | Flask (Python) | REST API server |
| Database | Neon (Serverless PostgreSQL) | Persistent data storage |
| Vector Storage | pgvector extension on Neon | Store and search 768-dim embeddings |
| ORM | SQLAlchemy (Flask-SQLAlchemy) | Database models and queries |
| AI / LLM | Google Gemini Flash | OCR, answer evaluation, text generation |
| Embeddings | Google Gemini Embedding-001 | Semantic vector generation (768 dimensions) |
| RAG Chunking | LangChain RecursiveCharacterTextSplitter | Split answer key text into chunks |
| Authentication | Flask-JWT-Extended | JWT token-based auth |
| Password Hashing | Werkzeug | Secure password storage |
| PDF Generation | fpdf2 | Downloadable evaluation reports |
| Frontend Framework | React 18 (via ESM, no build step) | Single Page Application |
| Routing | React Router DOM | Client-side navigation |
| HTTP Client | Axios | Frontend API calls |
| Animations | Framer Motion | Page transitions and UI animations |
| Charts | Chart.js + react-chartjs-2 | Score distribution, pass/fail pie chart |
| Icons | Lucide React | UI icons |
| CSS | Tailwind CSS (CDN) + CSS variables | Styling |

---

## 3. Project Folder Structure

```
ExamFileExtraction/
│
├── backend/
│   ├── app.py                      ← Flask app factory, blueprint registration
│   ├── .env                        ← Environment variables (DB URL, API keys, JWT secret)
│   ├── requirements.txt            ← Python dependencies
│   │
│   ├── db/
│   │   └── database.py             ← DB init, connection pool config, auto-migration
│   │
│   ├── models/
│   │   └── models.py               ← All SQLAlchemy table models
│   │
│   ├── routes/
│   │   ├── auth.py                 ← Register, Login, Profile endpoints
│   │   └── evaluation.py           ← All exam-related endpoints
│   │
│   ├── services/
│   │   ├── auth_service.py         ← Register/login business logic
│   │   ├── gemini_service.py       ← Gemini AI: OCR, embedding, evaluation
│   │   └── rag_service.py          ← RAG: chunking, embedding storage, vector search
│   │
│   ├── utils/
│   │   └── logger.py               ← Rich console logger for server logs
│   │
│   ├── templates/
│   │   └── index.html              ← Single HTML shell that loads React app
│   │
│   └── static/
│       └── js/
│           ├── app.js              ← React root, routing, auth state
│           ├── Auth.js             ← Login / Register page
│           ├── Navbar.js           ← Top navigation bar
│           ├── Dashboard.js        ← Main teacher dashboard (all tabs)
│           └── EvaluationResult.js ← Detailed result page per evaluation
│
└── uploads/                        ← Temporary uploaded files (auto-created)
```

---

## 4. Database Architecture

The database runs on **Neon (serverless PostgreSQL)** with the **pgvector** extension enabled.

### Tables

---

### 4.1 `users`
Stores teacher accounts.

| Column | Type | Description |
|---|---|---|
| id | VARCHAR(36) PK | UUID |
| username | VARCHAR(80) UNIQUE | Login username |
| password_hash | VARCHAR(255) | Bcrypt hashed password |
| created_at | DATETIME | Account creation time |

---

### 4.2 `teacher_profiles`
Stores optional profile information for each teacher.

| Column | Type | Description |
|---|---|---|
| id | VARCHAR(36) PK | UUID |
| teacher_id | VARCHAR(36) FK → users | One-to-one with user |
| display_name | VARCHAR(255) | Full display name |
| email | VARCHAR(255) | Email address |
| institution | VARCHAR(255) | School / university name |
| updated_at | DATETIME | Last updated time |

---

### 4.3 `subjects`
Organises answer keys by subject.

| Column | Type | Description |
|---|---|---|
| id | VARCHAR(36) PK | UUID |
| teacher_id | VARCHAR(36) FK → users | Owner teacher |
| name | VARCHAR(255) | Subject name (e.g. Mathematics) |
| created_at | DATETIME | Created time |

---

### 4.4 `answer_keys`
Stores uploaded reference answer key documents.

| Column | Type | Description |
|---|---|---|
| id | VARCHAR(36) PK | UUID |
| teacher_id | VARCHAR(36) FK → users | Owner teacher |
| subject_id | VARCHAR(36) FK → subjects | Optional subject tag |
| title | VARCHAR(255) | Answer key title |
| content_text | TEXT | OCR-extracted text from the file |
| file_path | VARCHAR(255) | Saved file path (if stored) |
| status | VARCHAR(20) | pending / processing / completed / failed |
| error_message | TEXT | Error details on failure |
| created_at | DATETIME | Upload time |

---

### 4.5 `answer_key_embeddings`
Stores vector embeddings of answer key text chunks for RAG search.

| Column | Type | Description |
|---|---|---|
| id | VARCHAR(36) PK | UUID |
| answer_key_id | VARCHAR(36) FK → answer_keys | Parent answer key |
| chunk_text | TEXT | One text chunk (up to 1000 chars) |
| embedding | Vector(768) | 768-dimensional Gemini embedding |
| created_at | DATETIME | Created time |

> **Note:** The `pgvector` extension stores embeddings as a 768-dimensional float array. Cosine distance is used for similarity search.

---

### 4.6 `student_papers`
Stores uploaded student answer sheet documents.

| Column | Type | Description |
|---|---|---|
| id | VARCHAR(36) PK | UUID |
| teacher_id | VARCHAR(36) FK → users | Uploading teacher |
| student_name | VARCHAR(255) | Name of the student |
| content_text | TEXT | OCR-extracted text from scanned paper |
| file_path | VARCHAR(255) | Saved file path |
| status | VARCHAR(20) | pending / processing / completed / failed |
| error_message | TEXT | Error details on failure |
| created_at | DATETIME | Upload time |

---

### 4.7 `evaluations`
Stores the final AI evaluation result for each student paper.

| Column | Type | Description |
|---|---|---|
| id | VARCHAR(36) PK | UUID |
| teacher_id | VARCHAR(36) FK → users | Teacher who triggered it |
| student_paper_id | VARCHAR(36) FK → student_papers | The evaluated paper |
| answer_key_id | VARCHAR(36) FK → answer_keys | Reference answer key used |
| total_marks | FLOAT | Total marks awarded |
| max_marks | FLOAT | Maximum possible marks (default 100) |
| results_json | JSON | Array of per-question results |
| created_at | DATETIME | Evaluation time |

The `results_json` column stores an array like:
```json
[
  {
    "question": "What is photosynthesis?",
    "student_answer": "Process by which plants make food using sunlight",
    "marks_awarded": 8.5,
    "feedback": "Good explanation, but missed the role of chlorophyll.",
    "reasoning": "Answer covers core concept but lacks detail on the mechanism."
  }
]
```

---

### Database Connection (Neon SSL Handling)

Neon serverless PostgreSQL goes idle after 5 minutes. The connection pool is configured to handle this:

```python
SQLALCHEMY_ENGINE_OPTIONS = {
    'pool_pre_ping': True,    # Test connection before each use
    'pool_recycle': 300,      # Recycle connections every 5 minutes
    'pool_size': 5,           # Max 5 persistent connections
    'max_overflow': 2,        # Allow 2 extra connections under load
    'connect_args': {'connect_timeout': 10}
}
```

---

## 5. Backend Architecture

### 5.1 Entry Point — `app.py`

The Flask app is created using the **Application Factory** pattern:

1. Loads environment variables from `.env`
2. Configures JWT secret key
3. Calls `init_db()` to set up the database and run migrations
4. Registers two Blueprints:
   - `auth_bp` at prefix `/auth`
   - `evaluation_bp` at prefix `/api`
5. A catch-all route `/<path>` returns `index.html` so React Router handles all frontend navigation

---

### 5.2 Database Layer — `db/database.py`

Responsibilities:
- Reads `NEON_DATABASE_URL` from environment
- Configures SQLAlchemy connection pool for Neon idle-drop resilience
- Enables the `pgvector` extension with `CREATE EXTENSION IF NOT EXISTS vector`
- Runs `db.create_all()` to create any missing tables on startup
- Runs an idempotent `ALTER TABLE` migration to add `subject_id` to `answer_keys` if it does not exist

---

### 5.3 Models Layer — `models/models.py`

Defines all 6 SQLAlchemy ORM models that map to PostgreSQL tables:
- `User` — teacher accounts
- `Subject` — subject categories
- `AnswerKey` — uploaded reference answer sheets
- `AnswerKeyEmbedding` — RAG vector chunks
- `StudentPaper` — uploaded student answer sheets
- `TeacherProfile` — editable teacher profile details
- `Evaluation` — final AI evaluation results

---

### 5.4 Auth Service — `services/auth_service.py`

Two methods:

**register(username, password)**
- Checks if username already exists
- Hashes the password using Werkzeug `generate_password_hash`
- Creates a new `User` record and saves to DB
- Returns the new user ID and username

**login(username, password)**
- Looks up user by username
- Verifies password using `check_password_hash`
- If valid, creates a JWT access token with `user.id` as the identity
- Returns the JWT token plus username

---

### 5.5 Gemini Service — `services/gemini_service.py`

This is the core AI interface. It wraps the `google.generativeai` SDK with three methods:

**get_embedding(text)**
- Calls `genai.embed_content` with model `models/gemini-embedding-001`
- Forces output to 768 dimensions using `output_dimensionality=768`
- Returns a list of 768 floats representing the semantic meaning of the text
- Used for both answer key chunk storage and student answer similarity queries

**extract_text_multimodal(file_content, mime_type)**
- If the file is an image: opens it with PIL and sends it to Gemini with the prompt "Extract all text from this image"
- If the file is a PDF: sends it as a `{"mime_type": "application/pdf", "data": bytes}` blob to Gemini
- Returns the raw extracted text string
- This is the OCR engine for both answer keys and student papers

**generate_evaluation(student_answer, reference_context, max_marks)**
- Takes a student's answer string, a list of relevant reference chunks, and the max marks for that question
- Sends a structured prompt to Gemini Flash asking it to act as an exam evaluator
- Requests a JSON response with three fields: `marks_awarded`, `feedback`, `reasoning`
- Returns the parsed JSON dict
- This is the core AI grading engine

**parse_answer_key(content)**
- Parses raw answer key text into structured question-answer pairs
- Returns a JSON array of `{question_text, answer_text}` objects
- Used for structured answer key analysis

---

### 5.6 RAG Service — `services/rag_service.py`

RAG = Retrieval-Augmented Generation. This service makes the answer key searchable.

**chunk_text(text)**
- Uses LangChain `RecursiveCharacterTextSplitter`
- Chunk size: 1000 characters
- Chunk overlap: 200 characters (so context is not lost at boundaries)
- Returns a list of text strings

**store_answer_key_chunks(answer_key_id, text_content)**
- Calls `chunk_text` to split the answer key text
- For each chunk, calls `gemini_service.get_embedding(chunk)` to get a 768-dim vector
- Creates an `AnswerKeyEmbedding` row with `answer_key_id`, `chunk_text`, and `embedding`
- Commits all chunks to the database in one transaction
- If any embedding fails, all are rolled back

**get_relevant_chunks(query_text, answer_key_id, top_k=3)**
- Converts the student's answer text into a 768-dim query embedding
- Runs a pgvector cosine distance search against all chunks belonging to the given `answer_key_id`
- Returns the top 3 most semantically similar chunks as a list of strings
- These chunks become the reference context given to Gemini for grading

---

### 5.7 Auth Routes — `routes/auth.py`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | /auth/register | No | Create new teacher account |
| POST | /auth/login | No | Login, returns JWT token |
| GET | /auth/profile | JWT | Get teacher profile details |
| PUT | /auth/profile | JWT | Update display name, email, institution |

---

### 5.8 Evaluation Routes — `routes/evaluation.py`

This is the largest route file. It handles all exam-related operations.

#### Subject Management
| Method | Endpoint | Description |
|---|---|---|
| GET | /api/subjects | List all subjects for the teacher |
| POST | /api/subjects | Create a new subject |
| DELETE | /api/subjects/{id} | Delete a subject |

#### Answer Key Management
| Method | Endpoint | Description |
|---|---|---|
| GET | /api/answer-keys | List all answer keys with subject names |
| POST | /api/upload/answer-key | Upload answer key file, starts background processing |
| GET | /api/answer-keys/{id}/status | Poll processing status |

#### Student Paper Management
| Method | Endpoint | Description |
|---|---|---|
| POST | /api/upload/student-paper | Upload student paper, starts background OCR |
| GET | /api/student-papers/{id}/status | Poll OCR processing status |

#### Evaluation
| Method | Endpoint | Description |
|---|---|---|
| POST | /api/evaluate | Run full AI evaluation |
| GET | /api/history | Get all past evaluations |
| GET | /api/results/{id} | Get full result details |
| GET | /api/results/{id}/download | Download PDF report |

#### Reports
| Method | Endpoint | Description |
|---|---|---|
| GET | /api/reports/subject/{id}/analytics | Subject-level analytics |
| GET | /api/reports/answer-key/{id}/export | Export results as CSV |

#### Background Processing

When a file is uploaded (answer key or student paper):
1. The file bytes are read immediately while the HTTP request is still alive
2. A database record is created with `status = 'pending'`
3. A Python daemon thread is launched to handle OCR and embedding in the background
4. The API immediately returns the record ID with `status: pending`
5. The frontend polls the status endpoint every 2 seconds until status is `completed` or `failed`

This prevents the HTTP request from timing out during long OCR operations.

---

## 6. Frontend Architecture

The frontend is a **React 18 Single Page Application** loaded via ES Modules directly in the browser — no build tool (no webpack, no Vite). React and all libraries are imported from CDN using `importmap` in `index.html`.

---

### 6.1 Entry Point — `templates/index.html`

- Defines CSS variables: `--accent`, `--border`, `--text-muted`, `--green`, `--red`, `--blue`, etc.
- Defines global utility CSS classes: `.glass`, `.btn`, `.btn-primary`, `.btn-ghost`, `.badge`, `.nav-item`, `.drop-zone`, `.input-field`, `.table-row`, `.stat-card`
- Contains a single `<div id="root">` where React mounts
- Loads `app.js` as an ES module

---

### 6.2 App Root — `app.js`

- Creates the React root and renders the app
- Manages global `user` state (loaded from `localStorage` on startup)
- Defines the `logout` function: clears `localStorage`, resets user state
- Sets up React Router with four routes:
  - `/login` → Auth page (if not logged in)
  - `/dashboard` → Dashboard (if logged in)
  - `/evaluation/:id` → Evaluation result detail page
  - `/` → Redirects based on auth state
- Passes `user` and `logout` as props down to child components

---

### 6.3 Auth Page — `Auth.js`

- Toggle between Login and Register forms
- On login success: saves JWT token and user object to `localStorage`, calls `setAuthUser` to update global state
- On register success: auto-switches to login form
- Shows inline error messages for failed attempts

---

### 6.4 Navbar — `Navbar.js`

- Displays the GradeAI logo
- Shows a logout button when user is logged in
- Renders at the top of every page

---

### 6.5 Dashboard — `Dashboard.js`

This is the largest frontend module. It contains the complete teacher workspace with a collapsible sidebar and six tabs.

#### Module-level shared components (stable identity across re-renders):

| Component | Description |
|---|---|
| `getGrade(totalMarks, maxMarks)` | Computes letter grade, label, colour for a score |
| `StatusBadge` | Coloured badge showing pending / processing / ready / failed |
| `PageShell` | Two-column layout wrapper used by all form tabs |
| `StatCard` | Small card with icon + number for the overview stats grid |
| `EmptyState` | Centred illustration shown when a list is empty |
| `SectionCard` | Glass card with optional header and action button |
| `FormField` | Label + icon + input wrapper for all form fields |
| `GradesTable` | Reusable table showing student, answer key, score, grade, date, view |

> **Important:** All shared components are defined at module scope (outside the Dashboard function). This prevents React from unmounting and remounting them on every keystroke, which was the cause of the "only one character typed" bug.

#### Six Sidebar Tabs:

**Overview**
- 4 stat cards: Total Grades, Average Score, Pass Rate, Ready Answer Keys
- Score Distribution bar chart (Chart.js)
- Pass/Fail doughnut chart
- Recent Grades table (last 8)

**Subjects**
- Left column: Add Subject form + summary stats card
- Right column: All subjects table with answer key counts and delete button

**Answer Keys**
- Left column: Upload form (subject dropdown, title input, file picker)
- Right column: All answer keys table with status badges and upload dates

**Grade Paper**
- Left column: Grading form (student name, answer key selector, file picker)
- Right column: Recent grades table + "How it works" step list

**All Grades**
- Full-width grades table showing every evaluation

**Profile**
- Left column: Edit form (display name, email, institution) backed by real DB
- Right column: Account info card (username, member since) + Your Stats + Sign Out button

#### State Management:

All state lives in a single `Dashboard` component using React `useState`:
- `history` — array of past evaluations
- `subjects` — array of subjects
- `answerKeys` — array of answer keys
- `profile` — teacher profile object
- `subjectName` — subject creation form
- `akTitle`, `akSubjectId`, `akFile` — answer key upload form
- `studentName`, `selectedAkId`, `paperFile` — grade paper form
- `profileForm` — profile edit form
- Various loading/error states

`fetchAll()` loads all four data sources in parallel using `Promise.all` on mount.

---

### 6.6 Evaluation Result — `EvaluationResult.js`

Accessed at `/evaluation/:id` after grading is complete.

Displays:
- Doughnut chart with the total score in the centre
- Large grade badge (letter + label + colour matching grade scale)
- Pass/Fail status
- Accuracy percentage + question count
- Student name
- Per-question breakdown cards showing:
  - Question number and marks awarded
  - Student's original answer (quoted)
  - AI evaluation synthesis (feedback)
  - Grading logic (reasoning)
- Bar chart of marks per question

Imports `getGrade` from `Dashboard.js` to ensure grade colours are consistent everywhere.

---

## 7. Complete Application Flow

### Flow 1: Teacher Registration and Login

```
Teacher opens browser
  → React app loads index.html
  → app.js checks localStorage for existing token
  → No token found → redirects to /login
  → Teacher fills Register form → POST /auth/register
  → AuthService hashes password, saves User to DB
  → Teacher fills Login form → POST /auth/login
  → AuthService verifies password, returns JWT token
  → Frontend saves token + user to localStorage
  → Redirects to /dashboard
  → Dashboard mounts, calls fetchAll() in parallel
```

---

### Flow 2: Upload and Process an Answer Key

```
Teacher goes to Answer Keys tab
  → Selects subject (optional), enters title, picks PDF/image file
  → Clicks "Upload & Process"
  → Frontend: POST /api/upload/answer-key (multipart/form-data)
  
  Backend:
    1. Reads file bytes immediately
    2. Creates AnswerKey record (status: pending)
    3. Starts background thread
    4. Returns {id, status: "pending"} immediately
  
  Background Thread:
    1. Status → "processing"
    2. Calls gemini_service.extract_text_multimodal() → raw text
    3. Saves text to answer_key.content_text
    4. Calls rag_service.store_answer_key_chunks():
       a. Splits text into ~1000 char chunks (200 overlap)
       b. For each chunk: get_embedding() → 768-dim vector
       c. Saves AnswerKeyEmbedding rows to DB
    5. Status → "completed"
  
  Frontend polls GET /api/answer-keys/{id}/status every 2 seconds
    → When status = "completed", shows Ready badge
```

---

### Flow 3: Grade a Student Paper (Full Pipeline)

```
Teacher goes to Grade Paper tab
  → Enters student name, selects answer key, picks scanned paper
  → Clicks "Grade Paper"

Step 1 — Upload Student Paper:
  POST /api/upload/student-paper
    → Creates StudentPaper record (status: pending)
    → Background thread: extract_text_multimodal() → content_text
    → Status → "completed"
  Frontend polls GET /api/student-papers/{id}/status every 2 seconds
  Status shows: "Extracting text from answer sheet..."

Step 2 — Run AI Evaluation:
  POST /api/evaluate {student_paper_id, answer_key_id, max_marks: 100}
  
  Backend evaluate() logic:
    1. Load student_paper.content_text from DB
    
    2. Gemini parses student text into questions/answers:
       Prompt: "Identify each question answered, return [{question_text, student_answer}]"
       Returns JSON array of Q&A pairs
    
    3. For each question:
       a. RAG Search:
          - Embed student_answer → 768-dim query vector
          - pgvector cosine_distance search on answer_key_embeddings
          - Returns top 3 most relevant answer key chunks
       
       b. Gemini Evaluation:
          - Sends: reference chunks + student answer + max_marks_per_question
          - Prompt: "You are an exam evaluator. Compare student answer with reference."
          - Returns: {marks_awarded, feedback, reasoning}
       
       c. Appends to results array, accumulates total_marks
    
    4. Saves Evaluation record to DB with results_json
    5. Returns evaluation ID + results

Step 3 — View Results:
  Frontend navigates to /evaluation/{id}
  EvaluationResult.js loads GET /api/results/{id}
  Displays full report with grade badge
```

---

## 8. Answer Evaluation Pipeline

This is the most important part of the system. Here is the step-by-step breakdown of how a student's answer is evaluated:

### Step 1 — OCR (Text Extraction)

The scanned answer sheet (PDF or photo) is sent to **Gemini Flash** with a multimodal prompt. Gemini reads the image and returns all visible text as a string. This text becomes `student_paper.content_text`.

### Step 2 — Question Parsing

The raw extracted text is sent to Gemini with the prompt:

> "The following is a student's answer sheet. Identify each question answered and provide the student's answer. Return a JSON array of objects: [{"question_text": "...", "student_answer": "..."}]"

Gemini returns a structured list of question-answer pairs from the student's paper.

### Step 3 — RAG Vector Search (per question)

For each student answer:
1. The student's answer text is converted to a 768-dimensional embedding vector by Gemini Embedding-001
2. This query vector is compared against all stored answer key chunks using **cosine distance** in pgvector
3. The 3 most semantically similar chunks from the answer key are retrieved

This means even if the student uses different words, the system finds the relevant part of the answer key based on meaning.

### Step 4 — AI Evaluation (per question)

The top 3 answer key chunks + the student's answer + the max marks per question are sent to Gemini Flash with the prompt:

> "You are a professional exam evaluator. Compare the student's answer with the reference context provided. Assign marks fairly (up to {max_marks}) and give constructive feedback."

Gemini returns structured JSON:
```json
{
  "marks_awarded": 7.5,
  "feedback": "Good understanding shown. Missing the specific mechanism.",
  "reasoning": "Student covered the main concept but omitted key details present in the reference."
}
```

### Step 5 — Aggregation

Marks from all questions are summed to get `total_marks`. The final `Evaluation` record is saved with the full `results_json` array.

---

## 9. Grading System

After evaluation, a letter grade is assigned based on the percentage score (total_marks / max_marks × 100).

### Grade Scale

| Grade | Score Range | Label | Colour |
|---|---|---|---|
| S | 90 – 100% | Outstanding | Gold / Amber |
| A | 80 – 89% | Excellent | Green |
| B | 70 – 79% | Good | Blue |
| C | 60 – 69% | Average | Indigo |
| D | 50 – 59% | Below Average | Orange |
| E | 40 – 49% | Poor | Rose / Pink |
| F | Below 40% | Fail | Red |

### Implementation

The grade function is implemented in two places to keep them in sync:

**Backend (evaluation.py)** — used for PDF reports and API history responses:
```python
def get_grade(total_marks, max_marks=100):
    pct = (total_marks / max_marks) * 100
    if pct >= 90: return 'S', 'Outstanding'
    if pct >= 80: return 'A', 'Excellent'
    if pct >= 70: return 'B', 'Good'
    if pct >= 60: return 'C', 'Average'
    if pct >= 50: return 'D', 'Below Average'
    if pct >= 40: return 'E', 'Poor'
    return 'F', 'Fail'
```

**Frontend (Dashboard.js)** — exported and used by both Dashboard and EvaluationResult:
```javascript
export const getGrade = (totalMarks, maxMarks = 100) => {
    const pct = (totalMarks / maxMarks) * 100;
    if (pct >= 90) return { grade: 'S', label: 'Outstanding', color: '#f59e0b', bg: '...' };
    if (pct >= 80) return { grade: 'A', label: 'Excellent',   color: '#10b981', bg: '...' };
    // ...
};
```

### Where Grades Are Displayed

- **All Grades table** — Grade column with a coloured square badge
- **Overview recent grades table** — Same grade badge
- **Evaluation Result page** — Large grade badge with letter + label + Pass/Fail status
- **PDF report download** — Grade letter and label printed in the header section
- **CSV export** — Grade column included in the spreadsheet

---

## 10. API Reference

All evaluation endpoints require the header: `Authorization: Bearer <jwt_token>`

### Auth Endpoints (prefix: /auth)

| Method | Route | Body | Response |
|---|---|---|---|
| POST | /auth/register | `{username, password}` | `{id, username}` |
| POST | /auth/login | `{username, password}` | `{access_token, username, id}` |
| GET | /auth/profile | — | `{username, display_name, email, institution, member_since}` |
| PUT | /auth/profile | `{display_name, email, institution}` | `{message}` |

### Evaluation Endpoints (prefix: /api)

| Method | Route | Body / Params | Response |
|---|---|---|---|
| GET | /api/subjects | — | `[{id, name}]` |
| POST | /api/subjects | `{name}` | `{id, name}` |
| DELETE | /api/subjects/{id} | — | `{message}` |
| GET | /api/answer-keys | — | `[{id, title, status, subject_id, subject_name, created_at}]` |
| POST | /api/upload/answer-key | form-data: file, title, subject_id | `{id, status, message}` |
| GET | /api/answer-keys/{id}/status | — | `{id, status, error_message, title}` |
| POST | /api/upload/student-paper | form-data: file, student_name | `{id, status, message}` |
| GET | /api/student-papers/{id}/status | — | `{id, status, error_message}` |
| POST | /api/evaluate | `{student_paper_id, answer_key_id, max_marks}` | `{id, total_marks, results}` |
| GET | /api/history | — | `[{id, student_name, answer_key_title, total_marks, max_marks, grade, grade_label, created_at}]` |
| GET | /api/results/{id} | — | `{id, student_name, total_marks, max_marks, results, created_at}` |
| GET | /api/results/{id}/download | — | PDF binary |
| GET | /api/reports/subject/{id}/analytics | — | `{subject_name, total_evaluations, average_score, pass_rate, answer_keys_stats}` |
| GET | /api/reports/answer-key/{id}/export | — | CSV file |

---

*Document generated for GradeAI — AI-powered Exam Evaluation System*
