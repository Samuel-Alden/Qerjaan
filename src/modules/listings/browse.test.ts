import { describe, expect, it } from "vitest";
import { browseQuery, nextCursor, parseBrowseFilters } from "./browse";

const id = "0f8e2b9a-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

describe("parseBrowseFilters", () => {
  it("reads valid filters", () => {
    const { filters, invalid } = parseBrowseFilters({
      category: id,
      mode: "in_person",
      price: "hourly",
      area: id,
      within: "25",
      sort: "nearest",
    });
    expect(invalid).toBe(false);
    expect(filters).toEqual({
      category: id,
      mode: "in_person",
      price: "hourly",
      area: id,
      within: 25,
      sort: "nearest",
    });
  });

  it("drops invalid values but keeps the rest", () => {
    const { filters, invalid } = parseBrowseFilters({
      category: "'; drop table--",
      within: "7",
      mode: "remote",
      cursor: "0|0|------------------------------------",
    });
    expect(invalid).toBe(true);
    expect(filters).toEqual({ mode: "remote" });
  });

  it("treats empty values as absent", () => {
    expect(parseBrowseFilters({ category: "", sort: "" })).toEqual({
      filters: {},
      invalid: false,
    });
  });

  it("uses the first value of repeated parameters", () => {
    expect(
      parseBrowseFilters({ mode: ["remote", "in_person"] }).filters.mode,
    ).toBe("remote");
  });
});

describe("cursors and query strings", () => {
  it("round-trips a cursor through the parser", () => {
    const cursor = nextCursor({ sortK1: 0, sortK2: -1766073600123, id });
    expect(parseBrowseFilters({ cursor }).filters.cursor).toBe(cursor);
  });

  it("builds a query string without empty values", () => {
    expect(browseQuery({ mode: "remote", within: 10 })).toBe(
      "?mode=remote&within=10",
    );
    expect(browseQuery({})).toBe("");
  });
});
