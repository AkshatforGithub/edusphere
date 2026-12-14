import { beforeAll, describe, expect, it } from "vitest";
// helpers first: it loads .env.local before lib/db creates the pool
import { hasDb, resetDb, users } from "./helpers";
import { bestSentence, keywords, templateAnswer } from "@/lib/assistant";

describe("assistant helpers", () => {
  it("extracts keywords", () => {
    expect(keywords("How do I remove duplicates?")).toEqual(["remove", "duplicate"]);
  });
  it("picks the most relevant sentence", () => {
    const body = "Intro sentence. Use drop_duplicates for repeated rows. Another line.";
    expect(bestSentence(body, ["duplicate"])).toBe("Use drop_duplicates for repeated rows.");
  });
  it("answers from sources or says it found nothing", () => {
    expect(templateAnswer([])).toContain("couldn't find");
    const text = templateAnswer([{ lesson_id: 1, title: "Joins", course_id: 2, course_title: "SQL", excerpt: "A JOIN combines rows." }]);
    expect(text).toContain('"Joins"');
  });
});

describe.skipIf(!hasDb)("assistant retrieval permissions", async () => {
  const { ask, findLessons } = await import("@/lib/assistant");
  const { saveFeedback } = await import("@/lib/services/assistant-feedback");
  beforeAll(resetDb);
  const saved = process.env.AI_GATEWAY_API_KEY;

  it("answers from unlocked lessons with sources", async () => {
    delete process.env.AI_GATEWAY_API_KEY;
    const r = await ask(users.alex, "how do I load a csv file?");
    expect(r.mode).toBe("lessons");
    expect(r.sources[0].title).toBe("Loading CSV files");
    process.env.AI_GATEWAY_API_KEY = saved;
  });

  it("never returns locked lessons or courses the learner is not in", async () => {
    // jo has only finished lesson 1, so "Cleaning messy data" (lesson 6) is locked for jo
    const jo = await findLessons(users.jo, "missing values duplicates cleaning");
    expect(jo.map((s) => s.lesson_id)).not.toContain(6);
    // alex is not enrolled in SQL Fundamentals
    const alex = await findLessons(users.alex, "LEFT JOIN rows");
    expect(alex.every((s) => s.course_id !== 2)).toBe(true);
  });

  it("stores feedback and validates it", async () => {
    await expect(saveFeedback(users.alex, { question: "q", answer: "a", helpful: false, correction: "It is read_csv" })).resolves.toHaveProperty("id");
    await expect(saveFeedback(users.alex, { question: "", answer: "a", helpful: true })).rejects.toMatchObject({ status: 400 });
  });
});
