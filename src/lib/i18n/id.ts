/**
 * Bahasa Indonesia dictionary (primary UI language, PRD §14).
 * Other locales must satisfy the `Dictionary` type derived from this file.
 */
export const id = {
  app: {
    name: "Qerjaan",
    tagline: "Temukan bantuan tepercaya untuk pekerjaan sekali jalan.",
    description:
      "Marketplace lokal untuk pekerjaan sekali jalan: temukan pekerja, tawarkan jasa, dan sepakati pekerjaan dengan aman.",
  },
  nav: {
    skipToContent: "Langsung ke konten utama",
    home: "Beranda",
  },
  home: {
    heading: "Bantuan untuk pekerjaan sekali jalan, dekat dengan Anda",
    intro:
      "Buat permintaan pekerjaan, temukan pekerja yang sesuai, atau tawarkan keahlian Anda. Segera hadir di Balikpapan.",
    comingSoon: "Segera hadir",
    pilotArea: "Wilayah uji coba: {city}",
  },
  footer: {
    copyright: "© {year} {name}",
  },
} as const;

type Widen<T> = T extends string ? string : { [K in keyof T]: Widen<T[K]> };

export type Dictionary = Widen<typeof id>;
