import { describe, expect, it } from "vitest";
import { MAX_SKILLS, skillIdsSchema, skillQuerySchema } from "./schemas";

const id = (n: number) =>
  `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;

describe("skillIdsSchema", () => {
  it("accepts up to 20 uuids and removes duplicates", () => {
    expect(skillIdsSchema.parse([id(1), id(2), id(1)])).toEqual([id(1), id(2)]);
    expect(skillIdsSchema.parse([])).toEqual([]);
  });

  it("rejects non-uuids and more than 20 ids", () => {
    expect(skillIdsSchema.safeParse(["ledeng"]).success).toBe(false);
    const many = Array.from({ length: MAX_SKILLS + 1 }, (_, i) => id(i));
    expect(skillIdsSchema.safeParse(many).success).toBe(false);
  });

  it("counts the limit after removing duplicates", () => {
    const repeated = Array.from({ length: MAX_SKILLS + 5 }, () => id(1));
    expect(skillIdsSchema.parse(repeated)).toEqual([id(1)]);
  });
});

describe("skillQuerySchema", () => {
  it("trims and bounds the query", () => {
    expect(skillQuerySchema.parse("  ledeng ")).toBe("ledeng");
    expect(skillQuerySchema.safeParse("a").success).toBe(false);
    expect(skillQuerySchema.safeParse("x".repeat(61)).success).toBe(false);
  });
});
