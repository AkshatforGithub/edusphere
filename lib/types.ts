// Response shapes used by the pages.
export type Status = "done" | "available" | "locked" | "submitted" | "failed";

export type Enrollment = {
  course_id: number;
  title: string;
  category: string;
  status: string;
  created_at: string;
  certificate_code: string | null;
  percent: number;
  lessons_done: number;
  lessons_total: number;
  next_lesson_id: number | null;
};

export type Course = {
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

export type CourseProgress = Course & {
  enrolled: boolean;
  percent: number;
  certificate_eligible: boolean;
  certificate: { code: string; issued_at: string } | null;
  topics: {
    id: number;
    title: string;
    position: number;
    lessons: { id: number; title: string; minutes: number; position: number; has_video: boolean; status: Status }[];
    assessments: { id: number; title: string; max_attempts: number; pass_percent: number; due_at: string | null; question_count: number; status: Status; attempts_used: number; best_percent: number | null }[];
    assignments: { id: number; title: string; due_at: string | null; pass_percent: number; status: Status }[];
  }[];
};

export type Certificate = { code: string; issued_at: string; course_id: number; course_title: string; category: string; instructor: string };
