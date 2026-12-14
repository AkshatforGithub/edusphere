import { z } from "zod";
import { audit } from "../audit";
import { query, tx } from "../db";
import { forbidden, notFound } from "../errors";
import { BUILDERS, requireRole, type User } from "../user";
import { parse } from "../validate";

export type CourseRow = {
  id: number;
  title: string;
  description: string;
  category: string;
  price_cents: number;
  owner_id: string;
  owner_name: string;
  prerequisite_course_id: number | null;
  prerequisite_title: string | null;
  published: boolean;
  lesson_count: number;
  minutes: number;
};

const courseSelect = `
  SELECT c.id, c.title, c.description, c.category, c.price_cents, c.owner_id, u.name AS owner_name,
         c.prerequisite_course_id, pc.title AS prerequisite_title, c.published,
         COUNT(l.id)::int AS lesson_count, COALESCE(SUM(l.minutes), 0)::int AS minutes
    FROM courses c
    JOIN users u ON u.id = c.owner_id
    LEFT JOIN courses pc ON pc.id = c.prerequisite_course_id
    LEFT JOIN topics t ON t.course_id = c.id
    LEFT JOIN lessons l ON l.topic_id = t.id`;

/** Learners see published courses; builders also see their own drafts; admins see everything. */
export async function listCourses(user: User, opts: { q?: string; category?: string; mine?: boolean } = {}) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (user.role === "admin") {
    if (opts.mine) where.push("TRUE");
  } else if (BUILDERS.includes(user.role)) {
    params.push(user.id);
    where.push(opts.mine ? `c.owner_id = $${params.length}` : `(c.published OR c.owner_id = $${params.length})`);
  } else {
    where.push("c.published");
  }
  if (opts.q) {
    params.push(`%${opts.q}%`);
    where.push(`(c.title ILIKE $${params.length} OR c.description ILIKE $${params.length})`);
  }
  if (opts.category) {
    params.push(opts.category);
    where.push(`c.category = $${params.length}`);
  }
  return query<CourseRow>(
    `${courseSelect} ${where.length ? "WHERE " + where.join(" AND ") : ""}
     GROUP BY c.id, u.name, pc.title ORDER BY c.id`,
    params,
  );
}

async function loadCourse(id: number) {
  const [course] = await query<CourseRow>(`${courseSelect} WHERE c.id = $1 GROUP BY c.id, u.name, pc.title`, [id]);
  if (!course) throw notFound("Course not found");
  return course;
}

export function canEdit(user: User, course: { owner_id: string }) {
  return user.role === "admin" || (BUILDERS.includes(user.role) && course.owner_id === user.id);
}

function assertCanView(user: User, course: CourseRow) {
  if (!course.published && !canEdit(user, course)) throw notFound("Course not found");
}

async function assertCanEditCourse(user: User, courseId: number) {
  requireRole(user, ...BUILDERS);
  const course = await loadCourse(courseId);
  if (!canEdit(user, course)) throw forbidden("You can only edit courses you own");
  return course;
}

async function courseIdForTopic(topicId: number) {
  const [row] = await query<{ course_id: number }>("SELECT course_id FROM topics WHERE id = $1", [topicId]);
  if (!row) throw notFound("Topic not found");
  return row.course_id;
}

export type Outline = CourseRow & {
  topics: {
    id: number;
    title: string;
    position: number;
    lessons: { id: number; title: string; minutes: number; position: number; has_video: boolean }[];
    assessments: { id: number; title: string; max_attempts: number; pass_percent: number; due_at: string | null; question_count: number }[];
    assignments: { id: number; title: string; due_at: string | null; pass_percent: number }[];
  }[];
};

/** Course with its full hierarchy. Lesson bodies and answer keys are not included. */
export async function getOutline(user: User, id: number): Promise<Outline> {
  const course = await loadCourse(id);
  assertCanView(user, course);
  const topics = await query<Outline["topics"][number]>(
    `SELECT t.id, t.title, t.position,
       COALESCE((SELECT json_agg(json_build_object('id', l.id, 'title', l.title, 'minutes', l.minutes,
                   'position', l.position, 'has_video', l.video_url IS NOT NULL) ORDER BY l.position)
                   FROM lessons l WHERE l.topic_id = t.id), '[]') AS lessons,
       COALESCE((SELECT json_agg(json_build_object('id', a.id, 'title', a.title, 'max_attempts', a.max_attempts,
                   'pass_percent', a.pass_percent, 'due_at', a.due_at,
                   'question_count', (SELECT COUNT(*) FROM questions q WHERE q.assessment_id = a.id)) ORDER BY a.id)
                   FROM assessments a WHERE a.topic_id = t.id), '[]') AS assessments,
       COALESCE((SELECT json_agg(json_build_object('id', s.id, 'title', s.title, 'due_at', s.due_at,
                   'pass_percent', s.pass_percent) ORDER BY s.id)
                   FROM assignments s WHERE s.topic_id = t.id), '[]') AS assignments
     FROM topics t WHERE t.course_id = $1 ORDER BY t.position`,
    [id],
  );
  return { ...course, topics };
}

const courseInput = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).default(""),
  category: z.string().trim().min(2).max(40).default("General"),
  price_cents: z.number().int().min(0).max(100000).default(0),
  prerequisite_course_id: z.number().int().positive().nullable().default(null),
});

export async function createCourse(user: User, input: unknown) {
  requireRole(user, ...BUILDERS);
  const data = parse(courseInput, input);
  if (data.prerequisite_course_id) await loadCourse(data.prerequisite_course_id);
  const [row] = await query<{ id: number }>(
    `INSERT INTO courses (title, description, category, price_cents, owner_id, prerequisite_course_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [data.title, data.description, data.category, data.price_cents, user.id, data.prerequisite_course_id],
  );
  await audit(user.id, "course.create", "course", row.id, { title: data.title });
  return loadCourse(row.id);
}

// no defaults here: a PATCH must only touch the fields it sends
const coursePatch = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().max(2000),
    category: z.string().trim().min(2).max(40),
    price_cents: z.number().int().min(0).max(100000),
    prerequisite_course_id: z.number().int().positive().nullable(),
    published: z.boolean(),
  })
  .partial()
  .strict();

export async function updateCourse(user: User, id: number, input: unknown) {
  const before = await assertCanEditCourse(user, id);
  const data = parse(coursePatch, input);
  if (data.prerequisite_course_id === id) throw forbidden("A course cannot require itself");
  if (data.prerequisite_course_id) await loadCourse(data.prerequisite_course_id);
  const keys = Object.keys(data) as (keyof typeof data)[];
  if (keys.length) {
    const sets = keys.map((k, i) => `${k} = $${i + 2}`);
    await query(`UPDATE courses SET ${sets.join(", ")} WHERE id = $1`, [id, ...keys.map((k) => data[k])]);
    const changes = Object.fromEntries(keys.map((k) => [k, { from: before[k as keyof CourseRow], to: data[k] }]));
    await audit(user.id, "course.update", "course", id, changes);
  }
  return loadCourse(id);
}

export async function addTopic(user: User, courseId: number, input: unknown) {
  await assertCanEditCourse(user, courseId);
  const { title } = parse(z.object({ title: z.string().trim().min(2).max(120) }), input);
  const row = await tx(async (c) => {
    // lock the course row so two topics added at once get different positions
    await c.query("SELECT id FROM courses WHERE id = $1 FOR UPDATE", [courseId]);
    const { rows } = await c.query(
      `INSERT INTO topics (course_id, title, position)
       VALUES ($1, $2, (SELECT COALESCE(MAX(position), 0) + 1 FROM topics WHERE course_id = $1::int))
       RETURNING id, title, position`,
      [courseId, title],
    );
    return rows[0];
  });
  await audit(user.id, "topic.create", "topic", row.id, { course_id: courseId, title });
  return row;
}

const lessonInput = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().max(20000).default(""),
  video_url: z.string().trim().max(500).nullable().default(null),
  minutes: z.number().int().min(1).max(600).default(5),
});

export async function addLesson(user: User, topicId: number, input: unknown) {
  const courseId = await courseIdForTopic(topicId);
  await assertCanEditCourse(user, courseId);
  const data = parse(lessonInput, input);
  const row = await tx(async (c) => {
    await c.query("SELECT id FROM topics WHERE id = $1 FOR UPDATE", [topicId]);
    const { rows } = await c.query(
      `INSERT INTO lessons (topic_id, title, body, video_url, minutes, position)
       VALUES ($1, $2, $3, $4, $5, (SELECT COALESCE(MAX(position), 0) + 1 FROM lessons WHERE topic_id = $1))
       RETURNING id, title, position`,
      [topicId, data.title, data.body, data.video_url, data.minutes],
    );
    return rows[0];
  });
  await audit(user.id, "lesson.create", "lesson", row.id, { topic_id: topicId, title: data.title });
  return row;
}

const assessmentInput = z.object({
  title: z.string().trim().min(2).max(160),
  max_attempts: z.number().int().min(1).max(10).default(3),
  pass_percent: z.number().int().min(0).max(100).default(70),
  due_at: z.iso.datetime({ offset: true }).nullable().default(null),
  questions: z
    .array(
      z
        .object({
          prompt: z.string().trim().min(3),
          options: z.array(z.string().trim().min(1)).min(2).max(6),
          correct_index: z.number().int().min(0),
          points: z.number().int().min(1).max(10).default(1),
        })
        .refine((q) => q.correct_index < q.options.length, "correct_index must point at an option"),
    )
    .min(1)
    .max(50),
});

export async function addAssessment(user: User, topicId: number, input: unknown) {
  const courseId = await courseIdForTopic(topicId);
  await assertCanEditCourse(user, courseId);
  const data = parse(assessmentInput, input);
  const id = await tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO assessments (topic_id, title, max_attempts, pass_percent, due_at) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [topicId, data.title, data.max_attempts, data.pass_percent, data.due_at],
    );
    const aid = rows[0].id as number;
    for (const [i, q] of data.questions.entries()) {
      await c.query(
        `INSERT INTO questions (assessment_id, prompt, options, correct_index, points, position) VALUES ($1, $2, $3, $4, $5, $6)`,
        [aid, q.prompt, JSON.stringify(q.options), q.correct_index, q.points, i + 1],
      );
    }
    return aid;
  });
  await audit(user.id, "assessment.create", "assessment", id, { topic_id: topicId, questions: data.questions.length });
  return { id, title: data.title };
}

const assignmentInput = z.object({
  title: z.string().trim().min(2).max(160),
  instructions: z.string().trim().max(5000).default(""),
  pass_percent: z.number().int().min(0).max(100).default(60),
  due_at: z.iso.datetime({ offset: true }).nullable().default(null),
  rubric: z
    .array(z.object({ criterion: z.string().trim().min(2).max(80), max: z.number().int().min(1).max(100) }))
    .min(1)
    .max(10),
});

export async function addAssignment(user: User, topicId: number, input: unknown) {
  const courseId = await courseIdForTopic(topicId);
  await assertCanEditCourse(user, courseId);
  const data = parse(assignmentInput, input);
  const [row] = await query<{ id: number }>(
    `INSERT INTO assignments (topic_id, title, instructions, rubric, pass_percent, due_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [topicId, data.title, data.instructions, JSON.stringify(data.rubric), data.pass_percent, data.due_at],
  );
  await audit(user.id, "assignment.create", "assignment", row.id, { topic_id: topicId, title: data.title });
  return { id: row.id, title: data.title };
}

export async function courseHistory(user: User, courseId: number) {
  await assertCanEditCourse(user, courseId);
  return query(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.detail, a.created_at, u.name AS actor
       FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
      WHERE (a.entity = 'course' AND a.entity_id = ($1::int)::text)
         OR (a.entity = 'topic' AND a.entity_id IN (SELECT id::text FROM topics WHERE course_id = $1::int))
         OR (a.entity = 'lesson' AND a.entity_id IN (SELECT l.id::text FROM lessons l JOIN topics t ON t.id = l.topic_id WHERE t.course_id = $1::int))
         OR (a.entity IN ('assessment', 'assignment') AND (a.detail->>'topic_id')::int IN (SELECT id FROM topics WHERE course_id = $1::int))
      ORDER BY a.created_at DESC LIMIT 50`,
    [courseId],
  );
}
