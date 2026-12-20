/**
 * Policy pages (M19, MOD-06). Plain-language drafts written from what the app
 * actually does; NOT legal advice. They carry a visible "draft" banner until a
 * lawyer approves them (PRD-12).
 *
 * LEGAL_VERSION must equal app_config 'legal_version' (a unit test checks the
 * migrations). Changing the text of the Terms or Privacy Notice means a new
 * version in both places, and everyone is asked to accept again.
 */
export const LEGAL_VERSION = "2026-12-20-draft";
export const LEGAL_DATE = "20 Desember 2026";

/** Still open (PRD-12): shown as visible placeholders, never invented. */
const OPERATOR = "[nama badan hukum pengelola: belum ditetapkan]";
const SUPPORT = "[alamat kontak dukungan: belum ditetapkan]";

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalDocument = {
  title: string;
  intro: string;
  sections: LegalSection[];
};

export const terms: LegalDocument = {
  title: "Syarat & Ketentuan",
  intro: `Syarat ini berlaku saat Anda memakai Qerjaan, layanan yang mempertemukan orang yang membutuhkan bantuan dengan orang atau usaha yang menawarkan jasa. Qerjaan dikelola oleh ${OPERATOR}.`,
  sections: [
    {
      heading: "1. Siapa yang boleh memakai Qerjaan",
      paragraphs: [
        "Anda harus berusia 18 tahun atau lebih. Saat mendaftar, Anda menyatakan hal ini dengan mencentang pernyataan usia.",
        "Satu akun memiliki satu profil. Profil dapat dipakai sebagai klien, sebagai penyedia jasa, atau keduanya. Perorangan maupun usaha boleh mendaftar.",
        "Anda bertanggung jawab menjaga kerahasiaan kata sandi Anda dan atas semua kegiatan di akun Anda.",
      ],
    },
    {
      heading: "2. Peran Qerjaan",
      paragraphs: [
        "Qerjaan adalah tempat untuk menemukan, mengundang, dan menyepakati pekerjaan. Qerjaan bukan pemberi kerja, bukan agen, dan bukan pihak dalam kesepakatan antara klien dan penyedia jasa.",
        "Pencocokan otomatis hanya mengirim undangan. Tidak ada pekerjaan yang ditetapkan tanpa persetujuan penyedia jasa dan konfirmasi kedua pihak atas syarat pekerjaan.",
        "Lencana dan ulasan membantu Anda menilai, tetapi bukan jaminan kualitas, keamanan, atau identitas seseorang.",
      ],
    },
    {
      heading: "3. Pembayaran",
      paragraphs: [
        "Pembayaran diatur langsung antara Anda dan pihak lain, di luar aplikasi ini. Kami tidak memproses, menyimpan, menahan, atau menjamin pembayaran apa pun, dan kami bukan layanan rekening bersama (escrow).",
        "Sepakati harga, waktu, dan cara pembayaran sebelum Anda mengonfirmasi syarat pekerjaan. Sengketa pembayaran dapat dilaporkan, tetapi Qerjaan tidak dapat mengembalikan atau menahan uang.",
      ],
    },
    {
      heading: "4. Yang tidak boleh dilakukan",
      paragraphs: [
        "Menawarkan atau meminta layanan yang terlarang (lihat halaman Layanan terlarang), melanggar hukum, menipu, melecehkan, mengancam, atau menyamar sebagai orang lain.",
        "Mengirim spam, membuat akun palsu, mengambil data pengguna lain secara massal, atau mencoba membobol keamanan layanan.",
      ],
    },
    {
      heading: "5. Laporan dan moderasi",
      paragraphs: [
        "Anda dapat melaporkan profil, layanan, kebutuhan, pesan, pekerjaan, dan ulasan. Orang yang dilaporkan tidak diberi tahu siapa pelapornya.",
        "Moderator dapat menyembunyikan konten, menangguhkan akun, dan menghentikan sementara pekerjaan yang dilaporkan karena masalah keselamatan atau sengketa pembayaran. Untuk menangani laporan, moderator dapat membaca percakapan tempat konten yang dilaporkan berada; setiap akses dicatat.",
        `Setiap tindakan moderasi dicatat dan dapat ditinjau kembali. Jika Anda tidak setuju dengan keputusan moderasi, hubungi ${SUPPORT}.`,
      ],
    },
    {
      heading: "6. Ulasan",
      paragraphs: [
        "Setelah pekerjaan selesai, kedua pihak dapat memberi ulasan dalam 14 hari. Ulasan tampil setelah keduanya mengirim atau setelah 14 hari, dan tidak dapat diubah. Ulasan harus jujur dan berdasarkan pekerjaan yang benar-benar terjadi.",
      ],
    },
    {
      heading: "7. Penangguhan dan penghentian",
      paragraphs: [
        `Kami dapat menangguhkan atau menutup akun yang melanggar syarat ini. Anda dapat berhenti memakai Qerjaan kapan saja; untuk menutup akun dan menghapus data, hubungi ${SUPPORT}.`,
      ],
    },
    {
      heading: "8. Batas tanggung jawab",
      paragraphs: [
        "Pekerjaan dilakukan oleh dan antara para pengguna. Sepanjang diizinkan hukum, Qerjaan tidak bertanggung jawab atas kualitas pekerjaan, pembayaran, kerugian, atau cedera yang timbul dari kesepakatan antara pengguna.",
      ],
    },
    {
      heading: "9. Perubahan",
      paragraphs: [
        "Jika syarat ini berubah, kami akan meminta Anda menyetujui versi baru sebelum melanjutkan memakai dasbor.",
      ],
    },
  ],
};

export const privacy: LegalDocument = {
  title: "Kebijakan Privasi",
  intro: `Kebijakan ini menjelaskan data apa yang disimpan Qerjaan, untuk apa, dan siapa yang dapat melihatnya. Pengelola data: ${OPERATOR}.`,
  sections: [
    {
      heading: "1. Data yang kami simpan",
      paragraphs: [
        "Akun: alamat email dan kata sandi (kata sandi disimpan dalam bentuk terenkripsi satu arah). Pernyataan usia 18+ dan waktu persetujuan Syarat & Kebijakan ini. Kami tidak meminta tanggal lahir.",
        "Profil: nama tampilan, jenis akun, bio, foto profil (data lokasi di dalam foto dihapus), zona waktu, keahlian, layanan, dan ketersediaan.",
        'Lokasi: untuk pekerjaan di lokasi, Anda memilih kelurahan. Kami menyimpan titik tengah kelurahan itu, bukan lokasi rumah Anda. Jika Anda memakai tombol "Gunakan lokasi saya", posisi perangkat hanya dipakai sekali untuk memilih kelurahan terdekat dan tidak disimpan.',
        "Kebutuhan dan pekerjaan: deskripsi, anggaran, jadwal, undangan, syarat yang disepakati, dan riwayat status. Alamat tugas untuk pekerjaan di lokasi disimpan sebagai teks pribadi.",
        "Pesan, ulasan, laporan, blokir, dan notifikasi Anda.",
        "Pencocokan: saat klien mencari penyedia jasa, kami menyimpan daftar kandidat beserta skor dan alasannya untuk pencocokan otomatis.",
        "Laporan dan moderasi: laporan menyimpan salinan konten yang dilaporkan (misalnya teks layanan atau pesan) dan identitas pelapor, yang hanya terlihat oleh moderator. Setiap tindakan moderasi dicatat beserta alasannya.",
        "Data teknis: alamat IP dan jenis perangkat diproses untuk keamanan masuk, pembatasan penyalahgunaan, dan log server oleh penyedia layanan kami.",
      ],
    },
    {
      heading: "2. Untuk apa data dipakai",
      paragraphs: [
        "Menjalankan layanan: menampilkan profil dan layanan, mencocokkan pekerjaan dengan penyedia jasa (berdasarkan keahlian, jarak perkiraan, ketersediaan, anggaran, dan ulasan), mengirim undangan dan notifikasi, serta menyimpan kesepakatan.",
        "Keamanan: mencegah penyalahgunaan (misalnya batas jumlah tindakan), menangani laporan, dan moderasi.",
        "Kami tidak menjual data Anda dan tidak memakai iklan atau pelacak analitik.",
      ],
    },
    {
      heading: "3. Siapa yang dapat melihat",
      paragraphs: [
        "Publik: nama tampilan, foto, kecamatan (bukan kelurahan atau alamat), keahlian, layanan aktif, dan ulasan yang sudah tampil. Hasil pencarian menunjukkan kisaran jarak, bukan titik lokasi.",
        "Pihak dalam pekerjaan: pesan dalam percakapan Anda, syarat yang disepakati, dan alamat tugas (hanya setelah penyedia jasa menerima undangan).",
        "Moderator: laporan dan konten yang dilaporkan. Moderator dapat membaca percakapan tempat konten yang dilaporkan berada (pesan terbaru dalam percakapan itu) hanya selama laporan masih terbuka, dengan alasan tertulis, dan setiap akses dicatat. Staf memakai verifikasi dua langkah.",
        "Orang yang Anda blokir tidak dapat melihat profil dan layanan Anda saat masuk.",
      ],
    },
    {
      heading: "4. Penyedia layanan",
      paragraphs: [
        "Data disimpan di Supabase (pusat data Singapura). Aplikasi dijalankan oleh Vercel. Email akun (konfirmasi pendaftaran, atur ulang kata sandi, dan perubahan email) dikirim melalui Brevo. Notifikasi lain hanya tampil di dalam aplikasi. Penyedia ini memproses data atas nama kami untuk menjalankan layanan.",
      ],
    },
    {
      heading: "5. Cookie",
      paragraphs: [
        "Kami hanya memakai cookie yang diperlukan agar Anda tetap masuk. Tidak ada cookie iklan atau analitik.",
      ],
    },
    {
      heading: "6. Penyimpanan dan penghapusan",
      paragraphs: [
        "Lama penyimpanan pesan, laporan, dan akun yang dihapus masih ditetapkan. Catatan moderasi disimpan untuk keperluan keamanan.",
        `Anda dapat meminta akses, perbaikan, atau penghapusan data Anda dengan menghubungi ${SUPPORT}.`,
      ],
    },
    {
      heading: "7. Perubahan",
      paragraphs: [
        "Jika kebijakan ini berubah, kami akan meminta Anda menyetujui versi baru.",
      ],
    },
  ],
};

export const safety: LegalDocument = {
  title: "Panduan keselamatan",
  intro:
    "Beberapa kebiasaan sederhana membantu Anda tetap aman saat bekerja dengan orang yang baru dikenal.",
  sections: [
    {
      heading: "Pekerjaan tatap muka",
      paragraphs: [
        "Untuk pekerjaan tatap muka, sebisa mungkin bertemu di tempat umum atau profesional, dan beri tahu orang yang Anda percaya tentang rencana Anda (waktu, lokasi, dan dengan siapa Anda bertemu). Jika Anda merasa tidak aman, batalkan dan laporkan melalui aplikasi.",
        "Alamat tugas baru terlihat setelah penyedia jasa menerima undangan. Jangan bagikan alamat rumah lebih awal dari yang perlu.",
      ],
    },
    {
      heading: "Pembayaran",
      paragraphs: [
        "Pembayaran diatur langsung antara Anda dan pihak lain, di luar aplikasi ini. Kami tidak memproses, menyimpan, menahan, atau menjamin pembayaran apa pun, dan kami bukan layanan rekening bersama (escrow). Pastikan harga, waktu, dan cara pembayaran sudah disepakati sebelum Anda mengonfirmasi.",
        "Waspadai permintaan membayar di muka penuh kepada orang yang belum Anda kenal, atau permintaan mentransfer ke rekening atas nama orang lain.",
      ],
    },
    {
      heading: "Percakapan",
      paragraphs: [
        "Tetap waspada: jangan membayar atau mengirim uang sebelum syarat pekerjaan disepakati, jangan membuka tautan yang mencurigakan, dan jangan pernah membagikan kode verifikasi (OTP) atau kata sandi.",
      ],
    },
    {
      heading: "Jika ada masalah",
      paragraphs: [
        'Blokir: dari profil seseorang, pilih "Blokir". Kalian tidak akan saling melihat atau mengundang lagi.',
        'Laporkan: pilih "Laporkan" pada profil, layanan, kebutuhan, pesan, pekerjaan, atau ulasan. Pelapor tidak pernah ditampilkan kepada orang yang dilaporkan.',
        "Laporan keselamatan atau sengketa pembayaran pada pekerjaan yang sedang berjalan akan menghentikan pekerjaan itu sementara sampai moderator meninjaunya.",
        "Dalam keadaan darurat, hubungi 112 atau layanan darurat setempat terlebih dahulu.",
      ],
    },
  ],
};

/** General rules; a draft for the product owner's review (prohibited-service policy). */
export const prohibited: LegalDocument = {
  title: "Layanan terlarang",
  intro:
    "Layanan berikut tidak boleh ditawarkan atau diminta di Qerjaan. Konten yang melanggar akan disembunyikan, dan akun dapat ditangguhkan.",
  sections: [
    {
      heading: "Selalu terlarang",
      paragraphs: [
        "Apa pun yang melanggar hukum Indonesia, termasuk jual beli atau pengantaran narkotika, obat keras tanpa resep, senjata, bahan peledak, atau barang curian.",
        "Layanan seksual atau dewasa, pendampingan berbayar, dan konten yang mengeksploitasi anak.",
        "Penipuan, pinjaman ilegal, judi, skema piramida, dan pembuatan dokumen palsu.",
        "Peretasan akun, pembuatan akun palsu, ulasan palsu, atau pengambilan data pribadi orang lain.",
        "Pekerjaan untuk anak di bawah 18 tahun, atau pekerjaan yang membahayakan keselamatan orang lain.",
      ],
    },
  ],
};
