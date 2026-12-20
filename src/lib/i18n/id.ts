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
    signIn: "Masuk",
    signUp: "Daftar",
    signOut: "Keluar",
    dashboard: "Dasbor",
    browse: "Cari layanan",
    loading: "Memuat…",
  },
  home: {
    heading: "Bantuan untuk pekerjaan sekali jalan, dekat dengan Anda",
    intro:
      "Buat permintaan pekerjaan, temukan pekerja yang sesuai, atau tawarkan keahlian Anda. Segera hadir di Balikpapan.",
    comingSoon: "Segera hadir",
    browse: "Cari layanan",
    pilotArea: "Wilayah uji coba: {city}",
  },
  auth: {
    fields: {
      email: "Email",
      password: "Kata sandi",
      passwordConfirm: "Ulangi kata sandi",
      newPassword: "Kata sandi baru",
      currentPassword: "Kata sandi saat ini",
      passwordHint:
        "Minimal 8 karakter, berisi setidaknya satu huruf dan satu angka.",
    },
    signUp: {
      title: "Buat akun",
      intro:
        "Satu akun untuk mencari bantuan dan menawarkan jasa. Khusus pengguna berusia 18 tahun ke atas.",
      submit: "Daftar",
      haveAccount: "Sudah punya akun?",
    },
    signIn: {
      title: "Masuk",
      submit: "Masuk",
      noAccount: "Belum punya akun?",
      forgotPassword: "Lupa kata sandi?",
    },
    checkEmail: {
      title: "Cek email Anda",
      body: "Kami telah mengirim tautan konfirmasi ke email Anda. Buka tautan tersebut untuk mengaktifkan akun.",
      notReceived:
        "Tidak menerima email? Periksa folder spam, atau kirim ulang tautan konfirmasi.",
      resend: "Kirim ulang tautan",
      resent:
        "Jika email tersebut terdaftar dan belum dikonfirmasi, kami telah mengirim ulang tautannya.",
    },
    forgotPassword: {
      title: "Lupa kata sandi",
      intro:
        "Masukkan email akun Anda. Kami akan mengirim tautan untuk mengatur ulang kata sandi.",
      submit: "Kirim tautan",
      sent: "Jika email tersebut terdaftar, kami telah mengirim tautan untuk mengatur ulang kata sandi.",
      backToSignIn: "Kembali ke halaman masuk",
    },
    updatePassword: {
      title: "Atur kata sandi baru",
      submit: "Simpan kata sandi",
      updated: "Kata sandi Anda telah diperbarui.",
    },
    confirmLink: {
      title: "Lanjutkan dari email",
      email:
        "Klik tombol di bawah ini untuk mengonfirmasi email dan masuk ke akun Anda.",
      recovery: "Klik tombol di bawah ini untuk mengatur kata sandi baru.",
      emailChange:
        "Klik tombol di bawah ini untuk mengonfirmasi alamat email baru Anda.",
      continue: "Lanjutkan",
      switchAccountWarning:
        "Anda sedang masuk sebagai {email}. Jika Anda melanjutkan, Anda akan keluar dari akun tersebut dan masuk ke akun dari tautan ini. Jika Anda tidak membuka tautan ini sendiri, jangan lanjutkan.",
    },
    linkError: {
      title: "Tautan tidak valid",
      body: "Tautan ini sudah kedaluwarsa atau pernah digunakan. Silakan minta tautan baru.",
      requestNewReset: "Minta tautan atur ulang kata sandi",
      resendConfirmation: "Kirim ulang tautan konfirmasi",
    },
    errors: {
      invalidEmail: "Masukkan alamat email yang valid.",
      passwordTooShort: "Kata sandi minimal 8 karakter.",
      passwordTooLong: "Kata sandi maksimal 72 karakter.",
      passwordNeedsLetterAndDigit:
        "Kata sandi harus berisi setidaknya satu huruf dan satu angka.",
      passwordRequired: "Masukkan kata sandi.",
      passwordMismatch: "Kata sandi tidak sama.",
      samePassword: "Kata sandi baru harus berbeda dari kata sandi lama.",
      weakPassword:
        "Kata sandi terlalu lemah. Gunakan kombinasi huruf dan angka yang lebih panjang.",
      invalidCredentials: "Email atau kata sandi salah.",
      emailNotConfirmed:
        "Email Anda belum dikonfirmasi. Buka tautan di email konfirmasi, atau kirim ulang tautannya.",
      rateLimited: "Terlalu banyak percobaan. Silakan coba lagi nanti.",
      captcha: "Verifikasi keamanan gagal. Muat ulang halaman dan coba lagi.",
      currentPasswordWrong: "Kata sandi saat ini salah.",
      reauthenticationNeeded:
        "Demi keamanan, minta tautan atur ulang kata sandi yang baru, lalu coba lagi.",
      generic: "Terjadi kesalahan. Silakan coba lagi.",
    },
  },
  profiles: {
    accountType: { individual: "Individu", business: "Bisnis" },
    timezones: {
      "Asia/Jakarta": "WIB (Waktu Indonesia Barat)",
      "Asia/Makassar": "WITA (Waktu Indonesia Tengah)",
      "Asia/Jayapura": "WIT (Waktu Indonesia Timur)",
    },
    capabilities: {
      client: "Saya ingin mencari bantuan",
      clientHint: "Buat permintaan pekerjaan dan undang pekerja.",
      worker: "Saya ingin menawarkan jasa",
      workerHint: "Tampilkan keahlian Anda dan terima undangan pekerjaan.",
      clientBadge: "Mencari bantuan",
      workerBadge: "Menawarkan jasa",
    },
    badges: {
      emailVerified: "Email terverifikasi",
      businessVerified: "Bisnis terverifikasi",
      businessUnverified: "Bisnis belum diverifikasi",
    },
    fields: {
      accountType: "Jenis akun",
      displayNameIndividual: "Nama tampilan",
      displayNameBusiness: "Nama bisnis",
      displayName: "Nama tampilan",
      bio: "Tentang Anda",
      bioHint: "Opsional. Maksimal 2.000 karakter.",
      timezone: "Zona waktu",
      capabilities: "Cara Anda menggunakan Qerjaan",
      capabilitiesHint:
        "Anda bisa memilih keduanya dan mengubahnya kapan saja.",
      ageAttestation: "Saya menyatakan bahwa saya berusia 18 tahun atau lebih.",
    },
    onboarding: {
      title: "Lengkapi profil Anda",
      intro: "Beberapa langkah singkat sebelum Anda mulai.",
      accountTypeHint: "Jenis akun tidak dapat diubah setelah profil dibuat.",
      submit: "Buat profil",
    },
    edit: {
      title: "Profil Anda",
      submit: "Simpan perubahan",
      saved: "Profil Anda telah disimpan.",
      viewPublic: "Lihat profil publik",
    },
    avatar: {
      title: "Foto profil",
      businessTitle: "Logo bisnis",
      alt: "Foto profil {name}",
      choose: "Pilih gambar",
      hint: "JPG, PNG, atau WebP, maksimal 5 MB. Gambar dipotong persegi dan data lokasi dari foto dihapus.",
      upload: "Unggah",
      remove: "Hapus foto",
      uploaded: "Foto profil Anda telah diperbarui.",
      removed: "Foto profil Anda telah dihapus.",
      errors: {
        missing: "Pilih gambar terlebih dahulu.",
        tooLarge: "Ukuran gambar maksimal 5 MB.",
        unsupported: "Gunakan gambar JPG, PNG, atau WebP.",
        invalid: "Gambar tidak dapat dibaca. Coba gambar lain.",
      },
    },
    public: {
      memberSince: "Bergabung sejak {date}",
      noBio: "Belum ada deskripsi.",
    },
    errors: {
      displayNameLength: "Nama harus 2 sampai 80 karakter.",
      bioTooLong: "Deskripsi maksimal 2.000 karakter.",
      accountTypeRequired: "Pilih jenis akun.",
      timezoneInvalid: "Pilih zona waktu.",
      ageAttestationRequired:
        "Anda harus berusia 18 tahun atau lebih untuk menggunakan Qerjaan.",
      emailNotConfirmed:
        "Konfirmasi email Anda terlebih dahulu sebelum membuat profil.",
      alreadyOnboarded: "Profil Anda sudah dibuat.",
      suspended: "Profil Anda sedang ditangguhkan dan tidak dapat diubah.",
    },
  },
  skills: {
    title: "Keahlian",
    intro:
      "Pilih jasa yang Anda tawarkan (maksimal 20). Keahlian ditampilkan di profil publik Anda.",
    workerOnly:
      'Aktifkan "Saya ingin menawarkan jasa" di profil Anda untuk memilih keahlian.',
    searchLabel: "Cari keahlian",
    results: "Hasil pencarian keahlian",
    searchHint: "Contoh: ledeng, desain logo, les gitar.",
    searching: "Mencari…",
    noResults: "Tidak ada keahlian yang cocok.",
    synonym: 'cocok dengan "{alias}"',
    add: "Tambah {name}",
    remove: "Hapus {name}",
    selected: "Keahlian terpilih",
    none: "Belum ada keahlian dipilih.",
    count: "{count} dari 20",
    save: "Simpan keahlian",
    saved: "Keahlian Anda telah disimpan.",
    publicTitle: "Keahlian",
    errors: {
      tooMany: "Maksimal 20 keahlian.",
      notAvailable:
        "Salah satu keahlian tidak lagi tersedia. Muat ulang halaman dan coba lagi.",
      workerNotEnabled:
        'Aktifkan "Saya ingin menawarkan jasa" terlebih dahulu.',
    },
  },
  workers: {
    settingsTitle: "Pengaturan pekerja",
    available: "Saya sedang menerima pekerjaan",
    availableHint:
      "Matikan jika Anda sedang tidak bisa menerima pekerjaan baru.",
    modes: "Jenis pekerjaan yang saya terima",
    physical: "Di lokasi (datang ke tempat klien)",
    physicalNeedsLocation: "Atur area layanan di bawah terlebih dahulu.",
    remote: "Jarak jauh (online)",
    saveSettings: "Simpan pengaturan",
    settingsSaved: "Pengaturan Anda telah disimpan.",
    locationTitle: "Area layanan",
    locationIntro:
      "Pilih kelurahan tempat Anda biasa bekerja, tidak harus rumah Anda. Kami hanya menyimpan titik tengah kelurahan, bukan lokasi persis Anda. Di profil publik hanya kecamatan yang ditampilkan, tetapi kelurahan dipakai untuk menghitung jarak di pencarian layanan, sehingga orang lain dapat memperkirakan kelurahan Anda (bukan alamat Anda).",
    district: "Kecamatan",
    area: "Kelurahan",
    choose: "Pilih…",
    radius: "Jarak tempuh maksimal",
    radiusOption: "{km} km",
    useMyLocation: "Gunakan lokasi saya",
    useMyLocationHint:
      "Opsional. Lokasi Anda hanya dipakai sekali untuk memilih kelurahan terdekat dan tidak disimpan.",
    locating: "Mencari kelurahan terdekat…",
    located: "Kelurahan terdekat: {name}, {district}. Periksa lalu simpan.",
    locationDenied:
      "Akses lokasi tidak diizinkan. Pilih kelurahan secara manual.",
    outsideArea:
      "Lokasi Anda di luar area yang tersedia (saat ini hanya Balikpapan). Pilih kelurahan secara manual.",
    lookupFailed:
      "Kelurahan terdekat tidak dapat dicari saat ini. Pilih kelurahan secara manual.",
    saveLocation: "Simpan area layanan",
    locationSaved: "Area layanan Anda telah disimpan.",
    deleteLocation: "Hapus lokasi",
    locationDeleted:
      "Lokasi Anda telah dihapus. Pekerjaan di lokasi dinonaktifkan.",
    noLocation:
      "Belum ada area layanan. Anda tetap bisa menerima pekerjaan jarak jauh.",
    currentLocation: "Saat ini: {name}, {district} · {km} km",
    public: {
      available: "Sedang menerima pekerjaan",
      unavailable: "Tidak menerima pekerjaan",
      physical: "Di lokasi",
      remote: "Jarak jauh",
      title: "Ketersediaan",
    },
    errors: {
      noWorkMode: "Pilih minimal satu jenis pekerjaan.",
      locationRequired:
        "Atur area layanan sebelum menerima pekerjaan di lokasi.",
      invalidRadius: "Pilih jarak tempuh dari daftar.",
      areaNotAvailable: "Pilih kelurahan dari daftar.",
      workerNotEnabled:
        'Aktifkan "Saya ingin menawarkan jasa" terlebih dahulu.',
    },
  },
  listings: {
    myTitle: "Layanan saya",
    myIntro:
      "Layanan adalah penawaran jasa yang bisa dilihat klien. Simpan sebagai draf, lalu terbitkan saat siap.",
    new: "Buat layanan baru",
    editTitle: "Ubah layanan",
    newTitle: "Layanan baru",
    empty: "Anda belum punya layanan.",
    workerOnly:
      'Aktifkan "Saya ingin menawarkan jasa" di profil Anda untuk membuat layanan.',
    countOf: "{count} dari {max} layanan aktif atau draf",
    fields: {
      title: "Judul",
      titleHint: '5–100 karakter, misalnya "Foto produk untuk toko online".',
      description: "Deskripsi",
      descriptionHint:
        "20–4.000 karakter. Jelaskan apa yang termasuk dan apa yang tidak. Teks biasa.",
      category: "Kategori",
      skills: "Keahlian terkait",
      skillsHint: "Pilih 1–5 keahlian dari kategori ini.",
      deliveryMode: "Cara kerja",
      priceType: "Jenis harga",
      price: "Harga (Rp)",
      priceHint: "Rupiah tanpa desimal, Rp1.000 sampai Rp100.000.000.",
      leadTime: "Perkiraan waktu pengerjaan (opsional)",
      leadTimeHint: 'Misalnya "1–2 hari" atau "selesai di hari yang sama".',
      choose: "Pilih…",
    },
    deliveryMode: {
      physical: "Di lokasi",
      remote: "Jarak jauh",
      either: "Di lokasi atau jarak jauh",
    },
    deliveryModeHint: {
      physical:
        'Perlu area layanan dan "Di lokasi" aktif di pengaturan pekerja.',
      remote: "Dikerjakan online.",
      either: "Perlu area layanan untuk pekerjaan di lokasi.",
    },
    priceType: {
      fixed: "Harga tetap",
      starting: "Mulai dari",
      hourly: "Per jam",
      quote: "Sesuai permintaan",
    },
    price: {
      fixed: "{amount}",
      starting: "Mulai {amount}",
      hourly: "{amount} / jam",
      quote: "Harga sesuai permintaan",
    },
    status: {
      draft: "Draf",
      active: "Aktif",
      paused: "Dijeda",
      archived: "Diarsipkan",
    },
    pausedPhysical:
      "Dijeda otomatis karena Anda tidak lagi menerima pekerjaan di lokasi.",
    hiddenByModeration: "Disembunyikan oleh moderator.",
    actions: {
      saveDraft: "Simpan draf",
      save: "Simpan perubahan",
      saveAndPublish: "Simpan dan terbitkan",
      publish: "Terbitkan",
      pause: "Jeda",
      resume: "Aktifkan lagi",
      archive: "Arsipkan",
      archiveConfirm:
        "Arsipkan layanan ini? Layanan yang diarsipkan tidak bisa diubah atau diaktifkan lagi, tetapi bisa diduplikasi.",
      duplicate: "Duplikasi",
      edit: "Ubah",
      view: "Lihat",
      back: "Kembali ke layanan saya",
    },
    messages: {
      saved: "Layanan disimpan.",
      published: "Layanan diterbitkan.",
      paused: "Layanan dijeda.",
      archived: "Layanan diarsipkan.",
      duplicated: "Draf baru dibuat dari layanan ini.",
    },
    errors: {
      invalidTitle: "Judul harus 5 sampai 100 karakter.",
      invalidDescription: "Deskripsi harus 20 sampai 4.000 karakter.",
      invalidPrice: "Masukkan harga Rp1.000 sampai Rp100.000.000.",
      priceNotAllowed: "Harga sesuai permintaan tidak memakai harga.",
      invalidLeadTime: "Perkiraan waktu maksimal 100 karakter.",
      invalidSkills: "Pilih 1 sampai 5 keahlian dari kategori yang dipilih.",
      categoryNotAvailable: "Kategori ini tidak tersedia.",
      chooseCategory: "Pilih kategori.",
      chooseDeliveryMode: "Pilih cara kerja.",
      choosePriceType: "Pilih jenis harga.",
      physicalRequiresArea:
        'Layanan di lokasi memerlukan area layanan dan "Di lokasi" aktif di pengaturan pekerja.',
      limitReached:
        "Anda sudah mencapai batas 20 layanan. Arsipkan layanan lama terlebih dahulu.",
      archived: "Layanan yang diarsipkan tidak bisa diubah.",
      invalidTransition: "Status layanan sudah berubah. Muat ulang halaman.",
      notFound: "Layanan tidak ditemukan.",
      workerNotEnabled:
        'Aktifkan "Saya ingin menawarkan jasa" terlebih dahulu.',
      emailNotConfirmed: "Konfirmasi email Anda sebelum menerbitkan layanan.",
      hidden: "Layanan yang disembunyikan moderator tidak bisa diduplikasi.",
      rateLimited:
        "Terlalu banyak perubahan dalam waktu singkat. Coba lagi nanti.",
    },
    public: {
      by: "oleh {name}",
      leadTime: "Waktu pengerjaan: {text}",
      skills: "Keahlian",
      otherListings: "Layanan",
      notTakingWork: "Penyedia sedang tidak menerima pekerjaan.",
    },
  },
  browse: {
    title: "Cari layanan",
    intro:
      "Temukan jasa dari pekerja dan bisnis di sekitar Anda. Harga dan cara pembayaran disepakati langsung dengan penyedia.",
    filters: "Saring hasil",
    category: "Kategori",
    skill: "Keahlian",
    any: "Semua",
    workMode: "Cara kerja",
    workModes: { in_person: "Di lokasi", remote: "Jarak jauh" },
    priceType: "Jenis harga",
    locationTitle: "Lokasi pekerjaan (untuk layanan di lokasi)",
    locationHint:
      "Pilih kelurahan tempat pekerjaan dilakukan. Pilihan ini hanya ada di alamat halaman dan tidak disimpan.",
    within: "Jarak maksimal",
    withinOption: "{km} km",
    sort: "Urutkan",
    sorts: { newest: "Terbaru", price: "Harga terendah", nearest: "Terdekat" },
    apply: "Terapkan",
    reset: "Hapus saringan",
    results: "Hasil pencarian",
    none: "Tidak ada layanan yang cocok. Coba ubah saringan.",
    next: "Halaman berikutnya",
    first: "Kembali ke halaman pertama",
    chooseArea:
      "Pilih lokasi pekerjaan untuk melihat jarak dan hanya layanan di lokasi yang menjangkau Anda.",
    band: {
      lte5: "Sekitar ≤ 5 km",
      "5_10": "Sekitar 5–10 km",
      "10_25": "Sekitar 10–25 km",
      "25_50": "Sekitar 25–50 km",
    },
    notTakingWork: "Tidak menerima pekerjaan",
    invalid: "Saringan tidak valid. Menampilkan semua layanan.",
  },
  gigs: {
    myTitle: "Kebutuhan saya",
    newTitle: "Buat kebutuhan baru",
    editTitle: "Ubah kebutuhan",
    intro:
      "Tulis pekerjaan yang Anda butuhkan. Saat ini hanya Anda yang dapat melihatnya; tahap berikutnya Anda dapat mengundang pekerja.",
    empty: "Anda belum membuat kebutuhan.",
    create: "Buat kebutuhan",
    view: "Lihat",
    clientOnly:
      'Aktifkan "Saya ingin mencari bantuan" di profil Anda untuk membuat kebutuhan.',
    status: {
      draft: "Draf",
      open: "Dibuka",
      filled: "Terisi",
      cancelled: "Dibatalkan",
      expired: "Kedaluwarsa",
    },
    deliveryMode: { physical: "Di lokasi", remote: "Jarak jauh" },
    deliveryModeHint: {
      physical: "Pekerja datang ke lokasi Anda.",
      remote: "Dikerjakan dari jauh (misalnya daring).",
    },
    budgetType: {
      fixed: "Harga tetap",
      range: "Rentang harga",
      negotiable: "Bisa dinegosiasikan",
    },
    scheduleType: {
      at: "Tanggal dan jam tertentu",
      window: "Rentang waktu",
      deadline: "Paling lambat",
      flexible: "Fleksibel (tanpa tanggal)",
    },
    cancelReason: {
      no_longer_needed: "Sudah tidak dibutuhkan",
      found_someone: "Sudah menemukan orang lain",
      changed_plans: "Rencana berubah",
      other: "Lainnya",
    },
    fields: {
      title: "Judul",
      titleHint: '5–100 karakter, misalnya "Perbaiki keran bocor".',
      description: "Deskripsi",
      descriptionHint:
        "20–4.000 karakter. Jelaskan pekerjaannya. Jangan tulis alamat lengkap di sini; gunakan kolom alamat yang privat.",
      deliverables: "Hasil yang diharapkan (opsional)",
      deliverablesHint: "Maksimal 2.000 karakter.",
      category: "Kategori",
      choose: "Pilih…",
      skills: "Keahlian yang dibutuhkan",
      skillsHint: "Pilih 1–5 keahlian dari kategori ini.",
      deliveryMode: "Cara pengerjaan",
      budgetType: "Anggaran",
      budgetAmount: "Harga (Rp)",
      budgetMin: "Minimal (Rp)",
      budgetMax: "Maksimal (Rp)",
      budgetHint: "Rupiah tanpa desimal, Rp1.000–Rp100.000.000.",
      budgetStrict: "Anggaran ketat",
      budgetStrictHint:
        "Jangan tampilkan pekerja yang harga layanannya di atas anggaran maksimal.",
      scheduleType: "Waktu",
      startsAt: "Mulai",
      endsAt: "Selesai",
      at: "Tanggal dan jam",
      deadlineAt: "Paling lambat",
      timezoneHint: "Waktu dalam {tz}.",
      location: "Lokasi pekerjaan",
      locationHint:
        "Pilih kelurahan tempat pekerjaan dilakukan. Pekerja hanya melihat kecamatan dan perkiraan jarak.",
      radius: "Cari pekerja dalam jarak",
      address: "Alamat lengkap (opsional, privat)",
      addressHint:
        "Maksimal 300 karakter. Hanya Anda yang melihatnya; nantinya hanya pekerja yang menerima undangan Anda yang dapat melihatnya.",
    },
    actions: {
      saveDraft: "Simpan sebagai draf",
      save: "Simpan perubahan",
      saveAndPublish: "Simpan dan buka",
      publish: "Buka kebutuhan",
      edit: "Ubah",
      cancel: "Batalkan kebutuhan",
      cancelReason: "Alasan (opsional)",
      cancelConfirm:
        "Batalkan kebutuhan ini? Tindakan ini tidak dapat diurungkan.",
      deleteDraft: "Hapus draf",
      deleteConfirm: "Hapus draf ini?",
      back: "Kembali ke kebutuhan saya",
    },
    messages: {
      saved: "Kebutuhan disimpan sebagai draf.",
      updated: "Perubahan disimpan.",
      published: "Kebutuhan dibuka.",
      publishedInvited: "Kebutuhan dibuka dan pekerja telah diundang.",
      cancelled: "Kebutuhan dibatalkan.",
      deleted: "Draf dihapus.",
      notPublished:
        "Kebutuhan disimpan sebagai draf, tetapi belum dapat dibuka:",
    },
    detail: {
      budget: "Anggaran",
      strict: "anggaran ketat",
      schedule: "Waktu",
      location: "Lokasi",
      radius: "Radius pencarian {km} km",
      address: "Alamat (privat)",
      deliverables: "Hasil yang diharapkan",
      skills: "Keahlian",
      cancelledBecause: "Dibatalkan: {reason}",
      expiredNote:
        "Waktu kebutuhan ini sudah lewat. Anda masih dapat membatalkannya, tetapi tidak dapat mengubahnya.",
      noDate: "Tanpa tanggal",
      window: "{start} – {end}",
      deadline: "Paling lambat {date}",
    },
    errors: {
      chooseCategory: "Pilih kategori.",
      chooseDeliveryMode: "Pilih cara pengerjaan.",
      chooseBudgetType: "Pilih jenis anggaran.",
      chooseScheduleType: "Pilih waktu.",
      chooseArea: "Pilih kelurahan dari daftar.",
      chooseRadius: "Pilih jarak pencarian.",
      invalidTitle: "Judul harus 5–100 karakter.",
      invalidDescription: "Deskripsi harus 20–4.000 karakter.",
      invalidDeliverables: "Hasil yang diharapkan maksimal 2.000 karakter.",
      invalidBudget: "Masukkan jumlah Rp1.000–Rp100.000.000 tanpa desimal.",
      invalidBudgetRange: "Maksimal harus lebih besar dari minimal.",
      invalidDate: "Masukkan tanggal dan jam yang valid.",
      invalidWindow: "Waktu selesai harus setelah waktu mulai.",
      invalidSchedule: "Periksa kembali waktu pekerjaan.",
      scheduleInPast: "Waktu pekerjaan harus di masa depan.",
      scheduleTooFar: "Waktu pekerjaan paling lambat satu tahun dari sekarang.",
      draftLimitReached:
        "Anda sudah memiliki jumlah maksimal draf. Hapus atau buka salah satunya terlebih dahulu.",
      invalidSkills: "Pilih 1–5 keahlian dari kategori yang dipilih.",
      categoryNotAvailable: "Kategori ini tidak tersedia.",
      invalidLocation: "Periksa kembali lokasi pekerjaan.",
      invalidAddress:
        "Alamat maksimal 300 karakter dan tidak boleh berisi karakter khusus.",
      physicalRequiresLocation:
        "Pekerjaan di lokasi membutuhkan kelurahan dan jarak pencarian.",
      limitReached:
        "Anda sudah memiliki jumlah maksimal kebutuhan yang dibuka. Batalkan salah satunya terlebih dahulu.",
      closed: "Kebutuhan ini sudah ditutup dan tidak dapat diubah.",
      expired: "Waktu kebutuhan ini sudah lewat dan tidak dapat diubah.",
      locked:
        "Selama ada undangan aktif, hanya judul, deskripsi, dan hasil yang diharapkan yang dapat diubah.",
      invalidTransition: "Tindakan ini tidak tersedia untuk kebutuhan ini.",
      invalidCancelReason: "Pilih alasan dari daftar.",
      notFound: "Kebutuhan tidak ditemukan.",
      clientNotEnabled:
        'Aktifkan "Saya ingin mencari bantuan" di profil Anda terlebih dahulu.',
      emailNotConfirmed: "Konfirmasi email Anda sebelum membuka kebutuhan.",
      rateLimited: "Terlalu banyak perubahan. Silakan coba lagi nanti.",
    },
  },
  matching: {
    title: "Pekerja yang cocok",
    find: "Cari pekerja",
    intro:
      "Daftar ini berisi pekerja yang memenuhi kebutuhan Anda, diurutkan menurut kecocokan keahlian, ketersediaan, jarak, dan anggaran. Urutan bukan jaminan kualitas: periksa profil dan layanan mereka.",
    none: "Belum ada pekerja yang cocok. Coba perluas jarak pencarian, kurangi keahlian yang diminta, atau periksa anggaran ketat.",
    notOpen:
      "Pencarian pekerja hanya tersedia untuk kebutuhan yang sedang dibuka.",
    inviteSoon: "Undangan akan tersedia segera.",
    viewProfile: "Lihat profil",
    viewListing: "Lihat layanan: {title}",
    page: "Halaman {page} dari {pages}",
    next: "Berikutnya",
    previous: "Sebelumnya",
    back: "Kembali ke kebutuhan",
    reasons: {
      skills: "Cocok {matched} dari {required} keahlian yang Anda minta",
      radius: "Dalam radius {km} km Anda",
      available: "Tersedia pada waktu Anda",
      price: "Harga layanan sesuai anggaran Anda",
    },
    errors: {
      rateLimited: "Terlalu banyak pencarian. Silakan coba lagi nanti.",
      notFound: "Kebutuhan tidak ditemukan.",
    },
  },
  invitations: {
    title: "Undangan",
    inboxTitle: "Undangan untuk saya",
    inboxEmpty: "Belum ada undangan.",
    gigSectionTitle: "Undangan",
    gigSectionEmpty:
      'Belum ada undangan. Gunakan "Cari pekerja" untuk mengundang hingga {max} pekerja sekaligus.',
    invite: "Undang",
    invited: "Sudah diundang",
    inviteTitle: "Undang {name}",
    note: "Catatan untuk pekerja (opsional)",
    noteHint:
      "Maksimal 500 karakter. Jangan tuliskan alamat lengkap: alamat ditampilkan setelah pekerja menerima.",
    price: "Usulan harga (Rp, opsional)",
    priceHint: "Harga akhir disepakati bersama sebelum pekerjaan dimulai.",
    send: "Kirim undangan",
    sent: "Undangan terkirim.",
    withdraw: "Tarik undangan",
    withdrawConfirm: "Tarik undangan untuk {name}?",
    withdrawn: "Undangan ditarik.",
    accept: "Terima",
    decline: "Tolak",
    declineReason: "Alasan menolak (opsional)",
    noReason: "Tanpa alasan",
    accepted: "Undangan diterima. Alamat lengkap kini ditampilkan.",
    declined: "Undangan ditolak.",
    release: "Batalkan penerimaan",
    releaseClient: "Lepaskan pekerja ini",
    releaseConfirm:
      "Batalkan undangan yang sudah diterima ini? Alamat tidak lagi ditampilkan dan slot undangan dibuka kembali.",
    released: "Undangan dibatalkan.",
    blockClient: "Blokir klien ini",
    from: "Dari {name}",
    expiresAt: "Berlaku sampai {time}",
    proposedPrice: "Usulan harga: {amount}",
    noteLabel: "Catatan dari klien",
    budget: "Anggaran",
    schedule: "Waktu",
    location: "Lokasi",
    address: "Alamat lengkap",
    areaApprox: "{area} · {band}",
    addressAfterAccept:
      "Alamat lengkap ditampilkan setelah Anda menerima undangan.",
    view: "Lihat undangan",
    unavailableName: "Profil tidak tersedia",
    fromListing: "Undang dengan layanan ini",
    fromListingIntro:
      "Isi kebutuhan Anda. Setelah dibuka, {name} otomatis diundang.",
    status: {
      pending: "Menunggu jawaban",
      accepted: "Diterima",
      declined: "Ditolak",
      expired: "Kedaluwarsa",
      withdrawn: "Ditarik",
      closed: "Ditutup",
      converted: "Disepakati",
      abandoned: "Dibatalkan",
    },
    declineReasons: {
      too_far: "Terlalu jauh",
      not_available: "Tidak tersedia pada waktunya",
      price_too_low: "Harga terlalu rendah",
      not_my_skill: "Bukan keahlian saya",
      other: "Lainnya",
    },
    declinedBecause: "Ditolak: {reason}",
    errors: {
      exists: "Pekerja ini sudah memiliki undangan aktif untuk kebutuhan ini.",
      cooldown:
        "Pekerja ini baru saja menolak atau undangannya Anda tarik. Coba lagi besok.",
      limitReached:
        "Kebutuhan ini sudah memiliki {max} undangan aktif. Tunggu jawaban atau tarik salah satunya.",
      notEligible: "Pekerja ini tidak dapat diundang untuk kebutuhan ini.",
      gigNotOpen: "Kebutuhan ini tidak sedang dibuka.",
      invalidNote:
        "Catatan maksimal 500 karakter dan tidak boleh berisi karakter khusus.",
      invalidPrice: "Masukkan harga antara Rp1.000 dan Rp100.000.000.",
      invalidListing: "Layanan ini tidak lagi tersedia.",
      expired: "Undangan ini sudah kedaluwarsa.",
      invalidTransition: "Tindakan ini tidak tersedia untuk undangan ini.",
      notFound: "Undangan tidak ditemukan.",
      rateLimited: "Terlalu banyak tindakan. Silakan coba lagi nanti.",
      inviteAfterPublish:
        "Kebutuhan dibuka, tetapi pekerja dari layanan tersebut tidak dapat diundang: {reason}",
    },
  },
  messaging: {
    title: "Pesan",
    listTitle: "Pesan saya",
    empty:
      "Belum ada percakapan. Percakapan dimulai saat klien mengirim undangan.",
    open: "Buka percakapan",
    chatWith: "Percakapan dengan {name}",
    about: "Tentang: {title}",
    unread: "Belum dibaca",
    noMessages: "Belum ada pesan. Mulai percakapan di sini.",
    you: "Anda",
    send: "Kirim",
    placeholder: "Tulis pesan…",
    label: "Pesan",
    closed:
      "Percakapan ini sudah ditutup karena undangannya berakhir. Riwayat tetap dapat dibaca.",
    // Wording approved for the pilot (OQ-21, 2026-12-20); legal review before public launch.
    safety:
      "Tetap waspada: jangan membayar atau mengirim uang sebelum syarat pekerjaan disepakati, jangan membuka tautan yang mencurigakan, dan jangan pernah membagikan kode verifikasi (OTP) atau kata sandi. Jika ada yang mencurigakan, Anda dapat memblokir pengguna ini dari profilnya.",
    unavailableName: "Profil tidak tersedia",
    errors: {
      closed: "Percakapan ini sudah ditutup.",
      invalid:
        "Pesan harus berisi 1 sampai 2.000 karakter tanpa karakter khusus.",
      notFound: "Percakapan tidak ditemukan.",
      rateLimited: "Terlalu banyak pesan. Silakan tunggu sebentar.",
    },
    live: "Pesan baru muncul otomatis.",
  },
  agreements: {
    title: "Syarat pekerjaan",
    open: "Sepakati syarat",
    intro:
      "Usulkan atau konfirmasi syarat akhir. Saat Anda mengusulkan, usulan itu sekaligus menjadi konfirmasi Anda; pekerjaan resmi disepakati setelah pihak lain mengonfirmasi versi yang sama.",
    deadline: "Syarat perlu disepakati sebelum {time}.",
    expired:
      "Batas waktu menyepakati syarat sudah lewat, jadi undangan ini dibatalkan. Klien dapat mengundang lagi.",
    notAccepted: "Syarat dapat dibahas setelah pekerja menerima undangan.",
    noTerms: "Belum ada usulan syarat.",
    latest: "Usulan terbaru (versi {version})",
    proposedByMe: "Diusulkan oleh Anda",
    proposedByOther: "Diusulkan oleh {name}",
    confirmedBoth: "Dikonfirmasi kedua pihak",
    waitingOther: "Menunggu konfirmasi {name}",
    waitingMe: "Menunggu konfirmasi Anda",
    confirm: "Konfirmasi versi {version}",
    confirmHint:
      "Dengan mengonfirmasi, Anda menyetujui syarat versi ini. Pekerjaan resmi disepakati setelah kedua pihak mengonfirmasi.",
    proposeTitle: "Usulkan syarat",
    proposeNew: "Usulkan perubahan",
    propose: "Kirim usulan",
    history: "Riwayat versi",
    version: "Versi {version}",
    fields: {
      scope: "Lingkup pekerjaan",
      scopeHint: "Jelaskan apa saja yang dikerjakan (minimal 20 karakter).",
      deliverables: "Hasil yang diharapkan (opsional)",
      priceType: "Jenis harga",
      fixed: "Harga total",
      hourly: "Per jam",
      price: "Harga total (Rp)",
      rate: "Tarif per jam (Rp)",
      hours: "Perkiraan jumlah jam",
      dueAt: "Selesai paling lambat ({tz})",
      payment: "Kesepakatan pembayaran (opsional)",
      paymentHint:
        'Misalnya "Tunai setelah selesai". Hanya catatan: aplikasi ini tidak memproses pembayaran.',
    },
    price: {
      fixed: "{amount}",
      hourly: "{rate}/jam × {hours} jam (perkiraan {total})",
    },
    messages: {
      proposed: "Usulan terkirim. Usulan ini sekaligus konfirmasi Anda.",
      confirmed: "Anda telah mengonfirmasi. Menunggu pihak lain.",
    },
    errors: {
      outdated:
        "Syarat sudah berubah. Periksa versi terbaru sebelum mengonfirmasi.",
      expired: "Batas waktu menyepakati syarat sudah lewat.",
      alreadyConfirmed: "Anda sudah mengonfirmasi versi ini.",
      invalidTransition: "Tindakan ini tidak tersedia saat ini.",
      gigNotOpen: "Kebutuhan ini tidak lagi dibuka.",
      notFound: "Undangan tidak ditemukan.",
      invalidScope:
        "Lingkup pekerjaan 20–4.000 karakter tanpa karakter khusus.",
      invalidDeliverables:
        "Hasil yang diharapkan maksimal 2.000 karakter tanpa karakter khusus.",
      invalidPrice:
        "Masukkan harga antara Rp1.000 dan Rp100.000.000 (untuk per jam: perkiraan totalnya).",
      invalidHours: "Masukkan perkiraan jam (1–1.000) untuk harga per jam.",
      invalidDueDate:
        "Pilih waktu selesai di masa depan (maksimal satu tahun).",
      invalidPayment:
        "Catatan pembayaran maksimal 500 karakter tanpa karakter khusus.",
      rateLimited: "Terlalu banyak tindakan. Silakan coba lagi nanti.",
    },
  },
  engagements: {
    title: "Pekerjaan",
    listTitle: "Pekerjaan saya",
    empty: "Belum ada pekerjaan yang disepakati.",
    view: "Lihat pekerjaan",
    with: "Bersama {name}",
    asClient: "Anda sebagai klien",
    asWorker: "Anda sebagai pekerja",
    confirmedAt: "Disepakati {time}",
    created:
      "Syarat disepakati kedua pihak. Pekerjaan resmi dimulai sesuai syarat di bawah.",
    status: {
      confirmed: "Disepakati",
      in_progress: "Sedang dikerjakan",
      completion_submitted: "Menunggu konfirmasi selesai",
      completed: "Selesai",
      cancelled: "Dibatalkan",
      under_review: "Sedang ditinjau",
    },
    cancelledSystem: "Dibatalkan oleh sistem.",
    actions: {
      start: "Tandai mulai dikerjakan",
      submit_completion: "Tandai selesai",
      confirm_completion: "Konfirmasi selesai",
      request_changes: "Minta perbaikan",
      cancel: "Batalkan pekerjaan",
    },
    confirmPrompts: {
      start: "Tandai pekerjaan ini mulai dikerjakan?",
      submit_completion:
        "Tandai pekerjaan ini selesai? Klien akan diminta mengonfirmasi.",
      confirm_completion:
        "Konfirmasi bahwa pekerjaan sudah selesai sesuai syarat?",
      request_changes:
        "Minta pekerja memperbaiki? Status kembali menjadi sedang dikerjakan.",
      cancel: "Batalkan pekerjaan ini? Tindakan ini tidak dapat dibatalkan.",
    },
    done: {
      in_progress: "Status diperbarui: sedang dikerjakan.",
      completion_submitted: "Ditandai selesai. Menunggu konfirmasi klien.",
      completed: "Pekerjaan selesai.",
      cancelled: "Pekerjaan dibatalkan.",
      reopened:
        "Kebutuhan dibuka kembali. Anda dapat mencari dan mengundang pekerja lagi.",
      closed: "Kebutuhan ditutup.",
    },
    cancelReason: "Alasan pembatalan",
    cancelNote: "Catatan (opsional)",
    cancelReasons: {
      schedule_conflict: "Jadwal bentrok",
      price_disagreement: "Tidak sepakat soal harga",
      no_show: "Pihak lain tidak datang",
      other_party_request: "Permintaan pihak lain",
      safety: "Masalah keamanan",
      other: "Lainnya",
      system: "Dibatalkan oleh sistem",
    },
    cancelledBy: "Dibatalkan oleh {who}: {reason}",
    you: "Anda",
    other: "pihak lain",
    waitingClient:
      "Menunggu klien mengonfirmasi selesai atau meminta perbaikan.",
    resolveTitle: "Lanjutkan kebutuhan ini?",
    resolveHint:
      "Pekerjaan ini dibatalkan. Buka kembali kebutuhan untuk mencari pekerja lain, atau tutup kebutuhannya.",
    reopen: "Buka kembali kebutuhan",
    close: "Tutup kebutuhan",
    timeline: "Riwayat status",
    roles: { client: "Klien", worker: "Pekerja", system: "Sistem" },
    changesRequested: "perbaikan diminta",
    errors: {
      invalidTransition: "Tindakan ini tidak tersedia untuk status saat ini.",
      invalidReason: "Pilih alasan pembatalan.",
      invalidNote: "Catatan maksimal 500 karakter tanpa karakter khusus.",
      notFound: "Pekerjaan tidak ditemukan.",
      gigExpired:
        "Waktu kebutuhan ini sudah lewat, jadi tidak dapat dibuka kembali. Tutup kebutuhan ini dan buat yang baru.",
      gigLimit: "Anda sudah memiliki jumlah maksimal kebutuhan yang dibuka.",
      rateLimited: "Terlalu banyak tindakan. Silakan coba lagi nanti.",
    },
    fields: {
      scope: "Lingkup pekerjaan",
      deliverables: "Hasil yang diharapkan",
      price: "Harga yang disepakati",
      dueAt: "Selesai paling lambat",
      mode: "Cara kerja",
      payment: "Kesepakatan pembayaran",
      address: "Alamat",
      area: "Wilayah",
    },
  },
  // Wording approved for the pilot (OQ-21, DECISIONS B.3, 2026-12-20); legal review before public launch.
  disclaimers: {
    payment:
      "Pembayaran diatur langsung antara Anda dan pihak lain, di luar aplikasi ini. Kami tidak memproses, menyimpan, menahan, atau menjamin pembayaran apa pun, dan kami bukan layanan rekening bersama (escrow). Pastikan harga, waktu, dan cara pembayaran sudah disepakati sebelum Anda mengonfirmasi.",
    inPerson:
      "Untuk pekerjaan tatap muka, sebisa mungkin bertemu di tempat umum atau profesional, dan beri tahu orang yang Anda percaya tentang rencana Anda (waktu, lokasi, dan dengan siapa Anda bertemu). Jika Anda merasa tidak aman, batalkan dan laporkan melalui aplikasi.",
  },
  notifications: {
    title: "Notifikasi",
    bell: "Notifikasi",
    bellUnread: "Notifikasi, {count} belum dibaca",
    empty: "Belum ada notifikasi.",
    markAll: "Tandai semua sudah dibaca",
    unread: "Baru",
    types: {
      invitation_received: '{name} mengundang Anda untuk "{title}".',
      invitation_accepted: '{name} menerima undangan Anda untuk "{title}".',
      invitation_declined: '{name} menolak undangan Anda untuk "{title}".',
      invitation_withdrawn: 'Undangan untuk "{title}" ditarik oleh klien.',
      invitation_closed:
        'Undangan untuk "{title}" ditutup karena kebutuhannya sudah terisi atau dibatalkan.',
      invitation_expired:
        'Undangan untuk {name} ("{title}") kedaluwarsa tanpa jawaban.',
      terms_proposed: '{name} mengusulkan syarat untuk "{title}".',
      engagement_confirmed: 'Syarat "{title}" telah disepakati dengan {name}.',
      engagement_started: '{name} menandai "{title}" mulai dikerjakan.',
      completion_submitted:
        '{name} menandai "{title}" selesai. Mohon konfirmasi.',
      changes_requested: '{name} meminta perbaikan untuk "{title}".',
      engagement_completed: '{name} mengonfirmasi "{title}" selesai.',
      engagement_under_review:
        'Pekerjaan "{title}" sedang ditinjau moderator dan dihentikan sementara.',
      engagement_review_resolved:
        'Moderator selesai meninjau "{title}". Lihat status terbarunya.',
      review_requested:
        'Pekerjaan "{title}" selesai. Beri ulasan untuk {name}.',
      review_revealed: 'Ulasan untuk "{title}" kini ditampilkan.',
      engagement_cancelled: '{name} membatalkan "{title}".',
    },
    someone: "Seseorang",
  },
  autoMatch: {
    title: "Cari otomatis",
    intro:
      "Kami mengundang pekerja paling cocok satu per satu. Jika ditolak atau tidak dijawab dalam 2 jam, kami mengundang berikutnya (maksimal 5 kali). Tidak ada yang ditugaskan tanpa menerima dan menyepakati syarat.",
    start: "Mulai cari otomatis",
    stop: "Hentikan",
    stopConfirm:
      "Hentikan pencarian otomatis? Undangan yang sedang menunggu akan ditarik.",
    resume: "Lanjutkan pencarian",
    status: {
      running: "Sedang mencari",
      awaiting_terms: "Pekerja menerima; menunggu kesepakatan syarat",
      paused: "Dijeda: syarat tidak disepakati dalam 24 jam",
      succeeded: "Berhasil: pekerjaan disepakati",
      exhausted: "Selesai tanpa hasil: tidak ada kandidat lagi",
      stopped: "Dihentikan",
      cancelled: "Dibatalkan",
    },
    attempts: "Percobaan {attempts} dari {max}",
    current: "Menunggu jawaban dari {name} sampai {time}",
    currentAccepted: "{name} menerima undangan",
    manualActive:
      "Pencarian otomatis tersedia setelah undangan manual selesai.",
    autoActive:
      "Pencarian otomatis sedang berjalan. Undangan manual tersedia setelah dihentikan.",
    none: "Belum ada pekerja yang cocok untuk dicari otomatis.",
    started: "Pencarian otomatis dimulai.",
    stopped: "Pencarian otomatis dihentikan.",
    resumed: "Pencarian otomatis dilanjutkan.",
    errors: {
      invitationsActive:
        "Selesaikan atau tarik undangan manual terlebih dahulu.",
      active: "Pencarian otomatis sudah berjalan.",
      gigNotOpen: "Kebutuhan ini tidak sedang dibuka.",
      notFound: "Pencarian tidak ditemukan.",
      rateLimited: "Terlalu banyak pencarian. Silakan coba lagi nanti.",
    },
  },
  reviews: {
    title: "Ulasan",
    give: "Beri ulasan",
    intro:
      "Ulasan ditampilkan setelah kedua pihak memberi ulasan, atau paling lambat {time}. Ulasan tidak dapat diubah setelah dikirim.",
    rating: "Nilai",
    stars: "{n} bintang",
    body: "Ulasan (opsional)",
    bodyHint: "Maksimal 1.000 karakter.",
    send: "Kirim ulasan",
    sent: "Ulasan Anda terkirim. Ulasan ditampilkan setelah pihak lain mengulas atau saat batas waktu berakhir.",
    yours: "Ulasan Anda",
    theirs: "Ulasan dari {name}",
    waiting:
      "Ulasan pihak lain ditampilkan setelah Anda mengulas atau saat batas waktu berakhir.",
    closed: "Batas waktu memberi ulasan sudah lewat.",
    asWorker: "Sebagai pekerja",
    asClient: "Sebagai klien",
    newProfile: "Baru",
    count: "{count} ulasan",
    summary: "{avg} dari 5 · {count} ulasan",
    none: "Belum ada ulasan.",
    hiddenName: "Pengguna",
    errors: {
      invalidRating: "Pilih nilai 1 sampai 5 bintang.",
      invalidReview: "Ulasan maksimal 1.000 karakter tanpa karakter khusus.",
      exists: "Anda sudah memberi ulasan untuk pekerjaan ini.",
      closed: "Batas waktu memberi ulasan sudah lewat.",
      notCompleted: "Ulasan dapat diberikan setelah pekerjaan selesai.",
      notFound: "Pekerjaan tidak ditemukan.",
      rateLimited: "Terlalu banyak ulasan. Silakan coba lagi nanti.",
    },
  },
  reports: {
    report: "Laporkan",
    title: "Laporkan {what}",
    what: {
      profile: "profil ini",
      listing: "layanan ini",
      gig: "kebutuhan ini",
      message: "pesan ini",
      engagement: "pekerjaan ini",
      review: "ulasan ini",
    },
    category: "Alasan",
    categories: {
      safety: "Keselamatan",
      fraud: "Penipuan",
      prohibited_service: "Layanan terlarang",
      harassment: "Pelecehan atau perilaku kasar",
      payment_dispute: "Sengketa pembayaran",
      other: "Lainnya",
    },
    description: "Keterangan (opsional)",
    descriptionHint:
      "Maksimal 2.000 karakter. Orang yang Anda laporkan tidak diberi tahu siapa pelapornya.",
    freezeHint:
      "Laporan keselamatan atau sengketa pembayaran akan menghentikan sementara pekerjaan ini sampai moderator meninjaunya.",
    send: "Kirim laporan",
    sent: "Laporan terkirim. Terima kasih, moderator akan meninjaunya.",
    myTitle: "Laporan saya",
    empty: "Anda belum membuat laporan.",
    status: {
      open: "Menunggu",
      in_review: "Sedang ditinjau",
      actioned: "Sudah ditinjau",
      dismissed: "Sudah ditinjau",
    },
    errors: {
      notFound: "Konten ini tidak dapat dilaporkan.",
      invalid: "Pilih alasan dan periksa keterangan (maksimal 2.000 karakter).",
      rateLimited:
        "Anda sudah membuat banyak laporan hari ini. Silakan coba lagi besok.",
    },
  },
  moderation: {
    title: "Moderasi",
    needAal2:
      "Alat moderasi memerlukan sesi yang sudah diverifikasi dua langkah.",
    verifyLink: "Verifikasi sekarang",
    queue: {
      open: "Perlu ditinjau",
      actioned: "Ditindak",
      dismissed: "Ditolak",
      empty: "Tidak ada laporan di sini.",
      onTarget: "{count} laporan terbuka untuk konten ini",
      mine: "Ditangani Anda",
    },
    report: {
      back: "Kembali ke antrean",
      reporter: "Pelapor",
      owner: "Pemilik konten",
      ownerHistory: "{total} laporan, {actioned} ditindak",
      staffOwner: "Akun staf",
      description: "Keterangan pelapor",
      noDescription: "Tanpa keterangan.",
      snapshot: "Isi saat dilaporkan",
      state: "Kondisi sekarang",
      hidden: "Disembunyikan",
      visible: "Terlihat",
      missing: "Konten sudah tidak ada.",
      history: "Riwayat moderasi",
      noHistory: "Belum ada tindakan.",
      byMe: "oleh Anda",
      viewTarget: "Buka konten",
    },
    actions: {
      reason: "Alasan (dicatat di log audit)",
      category: "Kategori kebijakan",
      take: "Tangani laporan ini",
      release: "Kembalikan ke antrean",
      actioned: "Tutup: sudah ditindak",
      dismissed: "Tutup: tidak melanggar",
      note: "Tambah catatan",
      hide: "Sembunyikan konten",
      unhide: "Tampilkan lagi",
      suspend: "Tangguhkan akun pemilik",
      reinstate: "Pulihkan akun pemilik",
      resolveTitle: "Selesaikan peninjauan pekerjaan",
      frozenTitle: "Pekerjaan pemilik yang sedang ditinjau",
      frozenWith: "Pekerjaan dengan {name} (sebelumnya: {status})",
      restore: "Kembalikan ke status sebelumnya",
      complete: "Tandai selesai",
      cancel: "Batalkan pekerjaan",
      readTitle: "Percakapan terkait",
      readHint:
        "Membaca percakapan dicatat di log audit (OQ-20). Isi alasan Anda.",
      read: "Baca percakapan",
      hiddenMessage: "(disembunyikan)",
      done: "Tindakan dicatat.",
      actionLabels: {
        note: "Catatan",
        report_status: "Status laporan",
        hide: "Disembunyikan",
        unhide: "Ditampilkan lagi",
        suspend: "Akun ditangguhkan",
        reinstate: "Akun dipulihkan",
        engagement_resolve: "Peninjauan pekerjaan selesai",
        conversation_read: "Percakapan dibaca",
      },
    },
    errors: {
      forbidden: "Anda tidak memiliki akses moderasi.",
      invalidReason: "Isi alasan (maksimal 2.000 karakter).",
      noChange: "Tidak ada yang berubah.",
      invalidTransition: "Tindakan ini tidak berlaku untuk status sekarang.",
      cannotSuspendStaff: "Akun staf tidak dapat ditangguhkan di sini.",
      ownCase: "Kasus tentang Anda sendiri harus ditangani moderator lain.",
      partyNotActive:
        "Pekerjaan tidak dapat dilanjutkan selama salah satu pihak tidak aktif.",
      reportClosed: "Laporan ini sudah ditutup.",
      notFound: "Data tidak ditemukan.",
      failed: "Tidak dapat memproses tindakan. Silakan coba lagi.",
    },
    notices: {
      title: "Pemberitahuan moderasi",
      markRead: "Tandai sudah dibaca",
      report_reviewed:
        "Laporan Anda tentang {what} sudah ditinjau. Terima kasih.",
      content_hidden:
        "Moderator menyembunyikan {what} milik Anda karena melanggar kebijakan: {category}.",
      content_restored: "Moderator menampilkan kembali {what} milik Anda.",
      account_suspended:
        "Akun Anda ditangguhkan karena melanggar kebijakan: {category}. Hubungi dukungan untuk mengajukan banding.",
      account_reinstated: "Akun Anda sudah dipulihkan.",
    },
  },
  staff: {
    securityTitle: "Keamanan akun staf",
    intro:
      "Moderator dan admin wajib memakai verifikasi dua langkah dengan aplikasi autentikator (misalnya Google Authenticator) sebelum dapat memakai alat moderasi.",
    enrolled: "Aplikasi autentikator sudah terdaftar.",
    verified: "Sesi ini sudah terverifikasi dua langkah.",
    notVerified: "Masukkan kode dari aplikasi autentikator untuk sesi ini.",
    enroll: "Daftarkan aplikasi autentikator",
    scan: "Pindai kode QR ini dengan aplikasi autentikator, lalu masukkan kode 6 angka.",
    secret: "Atau masukkan kunci ini secara manual: {secret}",
    code: "Kode 6 angka",
    verify: "Verifikasi",
    success: "Verifikasi dua langkah berhasil.",
    errors: {
      invalidCode: "Kode tidak cocok. Periksa jam ponsel Anda dan coba lagi.",
      failed: "Tidak dapat memproses permintaan. Silakan coba lagi.",
    },
  },
  unavailability: {
    title: "Tanggal tidak tersedia",
    intro:
      "Tambahkan tanggal saat Anda tidak dapat menerima pekerjaan. Tanggal ini tidak ditampilkan kepada siapa pun; kami hanya tidak menampilkan Anda untuk kebutuhan yang seluruh waktunya jatuh pada tanggal tersebut.",
    from: "Dari tanggal",
    to: "Sampai tanggal",
    add: "Tambah tanggal",
    remove: "Hapus",
    removeLabel: "Hapus {range}",
    empty: "Belum ada tanggal tidak tersedia.",
    added: "Tanggal tidak tersedia ditambahkan.",
    removed: "Tanggal tidak tersedia dihapus.",
    errors: {
      invalidDates: "Tanggal akhir tidak boleh sebelum tanggal mulai.",
      inPast: "Tanggal sudah lewat.",
      tooFar: "Tanggal maksimal satu tahun dari sekarang.",
      limitReached:
        "Anda sudah memiliki jumlah maksimal rentang tanggal. Hapus salah satunya terlebih dahulu.",
      notFound: "Rentang tanggal tidak ditemukan.",
      rateLimited: "Terlalu banyak perubahan. Silakan coba lagi nanti.",
    },
  },
  safety: {
    block: {
      button: "Blokir",
      confirm:
        "Blokir {name}? Saat masuk, Anda dan {name} tidak akan saling melihat profil dan layanan, dan nantinya tidak dapat saling mengundang atau mengirim pesan. {name} tidak diberi tahu.",
    },
    blocks: {
      title: "Pengguna yang diblokir",
      intro:
        "Orang yang Anda blokir tidak diberi tahu. Selama pemblokiran berlaku, Anda dan mereka tidak saling melihat profil dan layanan saat masuk. Pengunjung yang tidak masuk tetap dapat melihat keduanya.",
      empty: "Anda belum memblokir siapa pun.",
      unblock: "Buka blokir",
      unblockConfirm: "Buka blokir {name}?",
      unavailable: "Profil tidak tersedia",
    },
    messages: {
      blocked: "Pengguna telah diblokir.",
      unblocked: "Blokir telah dibuka.",
    },
    errors: {
      cannotBlockSelf: "Anda tidak dapat memblokir diri sendiri.",
      notFound: "Profil tidak ditemukan.",
      limitReached:
        "Anda telah mencapai batas jumlah pengguna yang dapat diblokir.",
      rateLimited: "Terlalu banyak tindakan. Silakan coba lagi nanti.",
    },
  },
  dashboard: {
    title: "Dasbor",
    signedInAs: "Masuk sebagai {email}",
    placeholder:
      "Profil dan fitur marketplace akan muncul di sini pada tahap berikutnya.",
    changePassword: "Ubah kata sandi",
  },
  notFound: {
    title: "Halaman tidak ditemukan",
    body: "Halaman yang Anda cari tidak ada atau sudah tidak tersedia.",
    home: "Kembali ke beranda",
  },
  footer: {
    copyright: "© {year} {name}",
    mapData: "Data wilayah © kontributor OpenStreetMap",
    policies: "Kebijakan",
  },
  legal: {
    links: {
      terms: "Syarat & Ketentuan",
      privacy: "Kebijakan Privasi",
      safety: "Panduan keselamatan",
      prohibited: "Layanan terlarang",
    },
    draftBanner:
      "Draf, menunggu tinjauan hukum. Teks ini ditulis dengan bahasa sederhana berdasarkan cara kerja aplikasi dan dapat berubah.",
    version: "Versi {version} · {date}",
    policyCategories: "Kategori yang dibatasi atau dilarang di aplikasi",
    noPolicyCategories:
      "Saat ini semua kategori di aplikasi diizinkan. Aturan umum di atas tetap berlaku.",
    policyStatus: {
      restricted: "Dibatasi (tidak dapat diterbitkan)",
      prohibited: "Dilarang",
    },
    acceptCheckbox: "Saya menyetujui Syarat & Ketentuan dan Kebijakan Privasi.",
    acceptLinks: "Baca {terms} dan {privacy}.",
    acceptRequired:
      "Anda perlu menyetujui Syarat & Ketentuan dan Kebijakan Privasi.",
    gate: {
      title: "Syarat & Kebijakan Privasi diperbarui",
      intro:
        "Sebelum melanjutkan, baca dan setujui versi terbaru Syarat & Ketentuan dan Kebijakan Privasi.",
      accept: "Setujui dan lanjutkan",
      mismatch:
        "Teks baru saja diperbarui. Muat ulang halaman dan baca versi terbaru.",
      failed: "Tidak dapat menyimpan persetujuan. Silakan coba lagi.",
    },
  },
} as const;

type Widen<T> = T extends string ? string : { [K in keyof T]: Widen<T[K]> };

export type Dictionary = Widen<typeof id>;
