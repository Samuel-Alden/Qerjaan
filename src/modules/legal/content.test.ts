import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGAL_VERSION, privacy, prohibited, safety, terms } from "./content";

describe("legal content", () => {
  it("matches the version the database asks users to accept", () => {
    // The latest migration that sets app_config 'legal_version' wins.
    const dir = join(process.cwd(), "supabase", "migrations");
    let latest: string | null = null;
    for (const file of readdirSync(dir).sort()) {
      const sql = readFileSync(join(dir, file), "utf8");
      const m = [...sql.matchAll(/'legal_version',\s*'"([^"]+)"'/g)].pop();
      if (m) latest = m[1];
    }
    expect(latest).toBe(LEGAL_VERSION);
  });

  it("has no empty sections", () => {
    for (const doc of [terms, privacy, safety, prohibited]) {
      expect(doc.sections.length).toBeGreaterThan(0);
      for (const s of doc.sections)
        expect(s.paragraphs.length).toBeGreaterThan(0);
    }
  });

  it("states the approved payment disclaimer", () => {
    const text = JSON.stringify(terms) + JSON.stringify(safety);
    expect(text).toContain("bukan layanan rekening bersama (escrow)");
  });
});

describe("legal text and version", () => {
  it("changes only together with LEGAL_VERSION", async () => {
    const { createHash } = await import("node:crypto");
    // Terms and Privacy are what users accept. If this fails, the text changed:
    // bump LEGAL_VERSION and app_config 'legal_version' (new migration), then
    // update the expected hash and version here together.
    const hash = createHash("sha256")
      .update(JSON.stringify({ terms, privacy }))
      .digest("hex")
      .slice(0, 16);
    expect({ version: LEGAL_VERSION, hash }).toMatchInlineSnapshot(`
      {
        "hash": "c11fe1cf9e51d877",
        "version": "2026-12-20-draft",
      }
    `);
  });
});
