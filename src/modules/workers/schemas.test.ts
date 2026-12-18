import { describe, expect, it } from "vitest";
import {
  coarsen,
  positionSchema,
  serviceAreaSchema,
  workerSettingsSchema,
} from "./schemas";

describe("workerSettingsSchema", () => {
  it("maps checkboxes to booleans", () => {
    expect(
      workerSettingsSchema.parse({ isAvailable: "on", acceptsRemote: "on" }),
    ).toEqual({
      isAvailable: true,
      acceptsPhysical: false,
      acceptsRemote: true,
    });
  });
});

describe("serviceAreaSchema", () => {
  const areaId = "00000000-0000-4000-8000-000000000001";
  it("accepts only the offered radii", () => {
    expect(serviceAreaSchema.parse({ areaId, travelRadiusM: "25000" })).toEqual(
      { areaId, travelRadiusM: 25000 },
    );
    expect(
      serviceAreaSchema.safeParse({ areaId, travelRadiusM: "7000" }).success,
    ).toBe(false);
    expect(
      serviceAreaSchema.safeParse({ areaId: "x", travelRadiusM: "5000" })
        .success,
    ).toBe(false);
  });
});

describe("coarsen", () => {
  it("keeps only 2 decimals (about 1 km)", () => {
    expect(coarsen(-1.243567)).toBe(-1.24);
    expect(coarsen(116.919512)).toBe(116.92);
  });
});

describe("positionSchema", () => {
  it("rejects impossible coordinates", () => {
    expect(positionSchema.safeParse({ lat: -1.24, lng: 116.9 }).success).toBe(
      true,
    );
    expect(positionSchema.safeParse({ lat: 91, lng: 0 }).success).toBe(false);
    expect(positionSchema.safeParse({ lat: Number.NaN, lng: 0 }).success).toBe(
      false,
    );
  });
});
