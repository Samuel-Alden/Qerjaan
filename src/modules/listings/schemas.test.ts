import { describe, expect, it } from "vitest";
import { formatListingPrice } from "./format";
import { listingFormSchema, parseRupiah } from "./schemas";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const base = {
  categoryId: uuid(1),
  title: "Foto produk UMKM",
  description: "Foto produk untuk toko online, termasuk edit dasar.",
  deliveryMode: "remote",
  priceType: "fixed",
  price: "150.000",
  skillIds: [uuid(2)],
};

describe("parseRupiah", () => {
  it("accepts whole rupiah with thousand separators", () => {
    expect(parseRupiah("150000")).toBe(150000);
    expect(parseRupiah("150.000")).toBe(150000);
    expect(parseRupiah("Rp 1.500.000")).toBe(1500000);
    expect(parseRupiah("2,500")).toBe(2500);
  });
  it("rejects decimals, negatives and text", () => {
    expect(parseRupiah("150.000,50")).toBeNull();
    expect(parseRupiah("1500.5")).toBeNull();
    expect(parseRupiah("-1000")).toBeNull();
    expect(parseRupiah("seratus")).toBeNull();
    expect(parseRupiah("1.50.000")).toBeNull();
  });
});

describe("listingFormSchema", () => {
  it("parses a valid listing into whole rupiah", () => {
    const parsed = listingFormSchema.parse(base);
    expect(parsed.priceIdr).toBe(150000);
    expect(parsed.leadTime).toBeNull();
  });
  it("requires a price within bounds except for quotes", () => {
    expect(listingFormSchema.safeParse({ ...base, price: "999" }).success).toBe(
      false,
    );
    expect(
      listingFormSchema.safeParse({ ...base, price: "100.000.001" }).success,
    ).toBe(false);
    expect(listingFormSchema.safeParse({ ...base, price: "" }).success).toBe(
      false,
    );
    const quote = listingFormSchema.parse({
      ...base,
      priceType: "quote",
      price: "",
    });
    expect(quote.priceIdr).toBeNull();
    expect(
      listingFormSchema.safeParse({
        ...base,
        priceType: "quote",
        price: "5000",
      }).success,
    ).toBe(false);
  });
  it("requires 1–5 distinct skills", () => {
    expect(listingFormSchema.safeParse({ ...base, skillIds: [] }).success).toBe(
      false,
    );
    const six = [1, 2, 3, 4, 5, 6].map(uuid);
    expect(
      listingFormSchema.safeParse({ ...base, skillIds: six }).success,
    ).toBe(false);
    expect(
      listingFormSchema.parse({ ...base, skillIds: [uuid(2), uuid(2)] })
        .skillIds,
    ).toEqual([uuid(2)]);
  });
  it("checks title and description lengths after trimming", () => {
    expect(
      listingFormSchema.safeParse({ ...base, title: "  Abc  " }).success,
    ).toBe(false);
    expect(
      listingFormSchema.safeParse({ ...base, description: "pendek" }).success,
    ).toBe(false);
  });
});

describe("formatListingPrice", () => {
  it("formats each price type", () => {
    const nbsp = /\u00a0/g;
    expect(formatListingPrice("fixed", 150000).replace(nbsp, " ")).toBe(
      "Rp 150.000",
    );
    expect(formatListingPrice("starting", 300000).replace(nbsp, " ")).toBe(
      "Mulai Rp 300.000",
    );
    expect(formatListingPrice("hourly", 50000).replace(nbsp, " ")).toBe(
      "Rp 50.000 / jam",
    );
    expect(formatListingPrice("quote", null)).toBe("Harga sesuai permintaan");
  });
});
