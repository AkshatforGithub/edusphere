DROP TABLE IF EXISTS ai_feedback, audit_log, notifications, certificates, submissions, assignments,
  attempts, questions, assessments, lesson_progress, payments, enrollments, lessons, topics, courses, users CASCADE;

CREATE TABLE users (
  id text PRIMARY KEY,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('learner', 'instructor', 'author', 'assessor', 'admin'))
);

CREATE TABLE courses (
  id serial PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General',
  price_cents int NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  owner_id text NOT NULL REFERENCES users(id),
  prerequisite_course_id int REFERENCES courses(id),
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE topics (
  id serial PRIMARY KEY,
  course_id int NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  position int NOT NULL,
  UNIQUE (course_id, position)
);

CREATE TABLE lessons (
  id serial PRIMARY KEY,
  topic_id int NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  video_url text,
  minutes int NOT NULL DEFAULT 5,
  position int NOT NULL,
  UNIQUE (topic_id, position)
);

CREATE TABLE enrollments (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  course_id int NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_id)
);

CREATE TABLE payments (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  course_id int NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  amount_cents int NOT NULL,
  status text NOT NULL CHECK (status IN ('succeeded', 'failed')),
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE lesson_progress (
  user_id text NOT NULL REFERENCES users(id),
  lesson_id int NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE assessments (
  id serial PRIMARY KEY,
  topic_id int NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  title text NOT NULL,
  max_attempts int NOT NULL DEFAULT 3 CHECK (max_attempts > 0),
  pass_percent int NOT NULL DEFAULT 70 CHECK (pass_percent BETWEEN 0 AND 100),
  version int NOT NULL DEFAULT 1,
  due_at timestamptz
);

CREATE TABLE questions (
  id serial PRIMARY KEY,
  assessment_id int NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  prompt text NOT NULL,
  options jsonb NOT NULL,
  correct_index int NOT NULL,
  points int NOT NULL DEFAULT 1,
  position int NOT NULL,
  UNIQUE (assessment_id, position)
);

CREATE TABLE attempts (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  assessment_id int NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  attempt_no int NOT NULL,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'graded')),
  answers jsonb,
  score int,
  max_score int,
  percent int,
  passed boolean,
  assessment_version int NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  UNIQUE (user_id, assessment_id, attempt_no)
);

CREATE TABLE assignments (
  id serial PRIMARY KEY,
  topic_id int NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  title text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  rubric jsonb NOT NULL,
  pass_percent int NOT NULL DEFAULT 60,
  due_at timestamptz
);

CREATE TABLE submissions (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  assignment_id int NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  content text NOT NULL,
  file_url text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'graded')),
  scores jsonb,
  total int,
  max_total int,
  passed boolean,
  feedback text,
  graded_by text REFERENCES users(id),
  graded_at timestamptz,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, assignment_id)
);

CREATE TABLE certificates (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  user_id text NOT NULL REFERENCES users(id),
  course_id int NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_id)
);

CREATE TABLE notifications (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  kind text NOT NULL,
  message text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id serial PRIMARY KEY,
  actor_id text REFERENCES users(id),
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai_feedback (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  course_id int REFERENCES courses(id) ON DELETE CASCADE,
  question text NOT NULL,
  answer text NOT NULL,
  helpful boolean NOT NULL,
  correction text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON topics (course_id);
CREATE INDEX ON lessons (topic_id);
CREATE INDEX ON enrollments (course_id);
CREATE INDEX ON attempts (assessment_id, user_id);
CREATE INDEX ON submissions (assignment_id, status);
CREATE INDEX ON notifications (user_id, read);
