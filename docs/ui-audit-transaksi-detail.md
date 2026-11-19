# AUDIT & RENCANA PERBAIKAN UI/UX DETAIL TRANSAKSI (MOBILE-FIRST)
**NPKR Portal — Sistem Booking & Monitoring Perumahan**  
*Tanggal: 15 November 2026*  
*Target Viewport Utama: Mobile (360px – 430px)* | *Target Sekunder: Tablet & Desktop (768px – 1024px+)*

---

## 1. PETA FILE TERKAIT & PERAN ARSITEKTURAL

Berikut adalah pemetaan seluruh file yang terlibat dalam perakitan halaman detail transaksi, ditelusuri secara rekursif dari halaman pemanggil hingga komponen leaf:

### 1.1 Halaman Rute Pemanggil (Next.js App Router)
| Path File | Peran & Aksesibilitas |
|---|---|
| `app/(dashboard)/admin/transaksi/[id]/page.tsx` | Halaman detail transaksi untuk **Admin** (memiliki akses edit penuh, catat pembayaran, oper PIC, dan mutasi tahap). |
| `app/(dashboard)/manager/transaksi/[id]/page.tsx` | Halaman detail transaksi untuk **Manager** (monitoring, mencatat pembayaran, oper PIC, dan melihat Transaction Journey). |
| `app/(dashboard)/marketing/transaksi/[id]/page.tsx` | Halaman detail transaksi untuk **Marketing** (hanya Marketing PIC transaksi yang `canEdit = true`; marketing non-PIC berstatus `read-only`). |

### 1.2 Layout Induk & Shell
| Path File | Peran & Catatan Mobile Layout |
|---|---|
| `app/(dashboard)/layout.tsx` | Server layout yang membungkus seluruh rute dashboard dengan `SessionProvider` dan `AppShell`. |
| `components/layout/AppShell.tsx` | Wrapper client komponen untuk `Sidebar`, `AppBar`, dan area konten `<main>`. Memiliki padding bawah mobile dinamis (`isMarketing ? "pb-24 md:pb-8" : "pb-8"`). `BottomNav` saat ini dinonaktifkan (`{/* <BottomNav /> */}`). |
| `components/layout/AppBar.tsx` | Top header fixed/sticky dengan tombol drawer sidebar mobile dan profil user. |
| `components/layout/Sidebar.tsx` | Menu navigasi desktop dan mobile drawer (sheet kiri). |

### 1.3 Komponen Utama & Shared
| Path File | Peran & Tanggung Jawab |
|---|---|
| `components/shared/transaction-detail-view.tsx` | **Orkestrator Server Component utama**. Mengambil data transaksi via Prisma, mengevaluasi role & PIC access control (`canEdit`, `canHandover`, `canManagePayment`), menghitung agregasi finansial, dan merender header, ringkasan, accordions, panel progres, dan audit journey. |
| `components/shared/transaction-financial-summary.tsx` | Kartu ringkasan pembayaran padat (progress bar, persentase, sisa tagihan) + Sheet riwayat mutasi pembayaran mobile (`?riwayat=1`) + Tabel pembayaran inline desktop (`#riwayat-pembayaran`). |
| `components/shared/transaction-customer-unit-accordions.tsx` | Dua kartu accordion untuk informasi identitas konsumen (KTP, TTL, Alamat, WA) dan informasi unit properti (Blok, Tipe, Metode Bayar). |
| `components/journey/transaction-journey-view.tsx` | Visualisasi histori perjalanan transaksi (Flow Tree View & Vertical Timeline) khusus role Manager. |

### 1.4 Komponen Forms & Action
| Path File | Peran & Tanggung Jawab |
|---|---|
| `components/forms/dynamic-action-panel.tsx` | Client orchestrator tahapan transaksi. Mengelola stepper, pemilihan langkah aktif via URL (`?langkah=`), rendering step panel yang sesuai, dan memicu server action update tahap. |
| `components/forms/quick-print-actions.tsx` | Tombol cetak berkas Surat Pesanan Rumah (SPR) dan Kwitansi pembayaran. |
| `components/forms/handover-dialog.tsx` | Dialog peralihan tugas Marketing PIC transaksi (`HandoverTransaksiDialog`). |
| `components/forms/pembayaran-modal.tsx` | Modal form pencatatan mutasi pembayaran baru (ITJ, DP, Cicilan, Pelunasan). |
| `components/forms/kpr-submission-section.tsx` | Export type definisi bank dan pengajuan KPR. |

### 1.5 Komponen Panel Transaksi (`components/transaksi/panel/*`)
| Path File | Peran & Tanggung Jawab |
|---|---|
| `transaksi-stepper.tsx` | Stepper navigasi visual tahapan transaksi (responsive desktop & mobile). |
| `step-banner.tsx` | Banner indikator saat pengguna melihat langkah yang bukan tahap berjalan server (saat ini dikomentari). |
| `step-pemberkasan.tsx` | Panel Langkah 1: Pengumpulan dan verifikasi kelengkapan berkas konsumen & data pemohon. |
| `step-proses-bank.tsx` | Panel Langkah 2 (KPR): Manajemen pengajuan bank per pemohon, status persetujuan (SP3K), dan riwayat pergantian pemohon. |
| `step-pembayaran.tsx` | Panel Langkah 2 (Cash): Monitoring pelunasan bertahap dan konfirmasi lunas 100%. |
| `step-akad-bast.tsx` | Panel Langkah 3: Pencatatan akad resmi dan checklist inspeksi fisik serah terima unit (BAST). |
| `sticky-action-bar.tsx` | Bar aksi bawah fixed di mobile dengan safe-area inset bottom padding. |
| `document-checklist.tsx` | Daftar interaktif checklist berkas dengan date-picker tanggal diterima. |
| `kpr-bank-card.tsx` | Kartu status pengajuan KPR per bank mitra (status badge, tanggal ajukan/keputusan, aksi maju status). |
| `other-options-sheet.tsx` | Sheet aksi koreksi administratif (Mundur Tahap & Batalkan Transaksi). |
| `ajukan-kpr-sheet.tsx` | Sheet form pengajuan KPR ke bank mitra rekanan. |
| `catat-akad-sheet.tsx` | Sheet form pencatatan akad kredit / AJB dan nama notaris. |
| `rencana-jadwal-sheet.tsx` | Sheet form pencatatan estimasi tanggal rencana akad. |
| `ganti-pemohon-sheet.tsx` | Sheet pergantian pemohon KPR transaksi dengan pencatatan audit. |
| `profile-sheet.tsx` | Sheet form pengisian status pernikahan dan status pekerjaan pemohon aktif. |

### 1.6 Library Domain & Aturan Bisnis (Wajib Dijaga / Tidak Diubah)
| Path File | Peran & Aturan yang Wajib Dilindungi |
|---|---|
| `lib/transaksi/stage-map.ts` | SSOT mapping tahap mikro ke makro (`MAKRO_OF`), urutan langkah UI (`getUiStepsForMetode`), dan status terkunci/selesai. |
| `lib/transaksi/document-rules.ts` | Evaluator berkas wajib per metode bayar, kategori unit, status pernikahan, dan pekerjaan. |
| `lib/transaksi/apply-stage.ts` | Aturan mutasi tahap transaksi pada Prisma database. |
| `actions/transaksi.action.ts` | Server action update status tahap, verifikasi dokumen, pencatatan pembayaran, dan optimistic locking version guard. |
| `actions/kpr.action.ts` | Server action pengajuan KPR, update status bank, penolakan, dan pembatalan pengajuan bank. |
| `actions/pemohon.action.ts` | Server action penggantian pemohon KPR dengan optimistic locking version guard. |

---

## 2. VERIFIKASI MENDALAM TEMUAN AWAL (POIN 1.3)

Semua temuan awal telah diverifikasi langsung terhadap kode sumber riil:

| Poin Temuan | Status Verifikasi | Bukti Kode Riil & Analisis |
|---|---|---|
| **1. Cek `canEdit` pada tombol "Catat" di Sheet Mobile & prop `targetItj`/`targetDp` tak terpakai** | **TERKONFIRMASI (100% Valid)** | Pada `components/shared/transaction-financial-summary.tsx` baris 375–391, tombol `<PembayaranModal>` di dalam header `SheetContent` dibungkus dalam blok `{( <PembayaranModal ... /> )}` tanpa memeriksa kondisi `canEdit`. Akibatnya, pengguna read-only (misal marketing non-PIC) melihat tombol "Catat" di header sheet mobile. Selain itu, baris 122–131 mendefinisikan prop `targetItj` dan `targetDp` tetapi tidak mendestrukturisasi atau menggunakannya sama sekali di dalam komponen. |
| **2. `DynamicActionPanel` tidak meneruskan `isAdvancing` & `kategoriUnit` ke `StepPemberkasan`** | **TERKONFIRMASI (100% Valid)** | Pada `components/forms/dynamic-action-panel.tsx` baris 464–486, `<StepPemberkasan>` dipanggil tanpa prop `kategoriUnit={kategoriUnit}` dan tanpa `isSubmittingAdvance={isAdvancing}`. Akibatnya, pada transaksi Cash, tombol "Lanjut ke pembayaran" tidak menampilkan spinner loading saat transaksi sedang dimutasi di server, dan perhitungan berkas jatuh ke fallback `KOMERSIL`. |
| **3. `StepBanner` dikomentari, stepper memiliki mode "pratinjau" dan label membingungkan** | **TERKONFIRMASI (100% Valid)** | Pada `components/forms/dynamic-action-panel.tsx` baris 455–460, `<StepBanner>` dikomentari. Di `components/transaksi/panel/transaksi-stepper.tsx` baris 249–256, terdapat teks status mobile `"Tahap Berjalan"` vs `"Pratinjau Langkah"`. Ikon gembok dan titik amber di stepper membingungkan user awam karena mereka mengira tahapan terkunci secara fatal. |
| **4. Teks hardcoded "Melihat Langkah 2" di `StepProsesBank`** | **TERKONFIRMASI (100% Valid)** | Pada `components/transaksi/panel/step-proses-bank.tsx` baris 428–431: `<span className="text-slate font-medium">Melihat Langkah 2 · Posisi aktif berbeda</span>`. Teks ini hardcoded dan tidak informatif bagi pengguna awam mengenai apa yang sebenarnya sedang terjadi. |
| **5. Tombol menumpuk di Sticky Bar `StepProsesBank`, duplikasi "Ajukan ke Bank Lain", tabel 8 kolom di mobile** | **TERKONFIRMASI (100% Valid)** | Di `components/transaksi/panel/step-proses-bank.tsx`: <br>1. Sticky bar menampung 4 tombol sekaligus (Opsi Lainnya, Rencana Akad, + Bank Lain, dan Catat Akad Kredit) ditambah teks status. Di layar 360px–390px, ini menumpuk menjadi 3–4 baris dan menutupi konten bawah halaman. <br>2. Tombol pengajuan bank muncul di 3 tempat berbeda: header baris 254 (`Ajukan ke Bank Lain`), empty state baris 280 (`+ Ajukan ke Bank Pertama`), dan sticky bar baris 470 (`+ Bank Lain`). <br>3. Riwayat penggantian pemohon dirender sebagai elemen `<table>` dengan 8 kolom (baris 336–405) yang memaksa horizontal scroll di mobile. |
| **6. Urutan section berbeda antara mobile dan desktop (`order-*`), tombol Handover & Print bertumpuk** | **TERKONFIRMASI (100% Valid)** | Di `components/shared/transaction-detail-view.tsx` baris 326–491: di mobile urutan halamannya adalah Header (1) $\rightarrow$ Financial Summary (2) $\rightarrow$ DynamicActionPanel (3) $\rightarrow$ Accordion Konsumen (4) $\rightarrow$ Journey (5). Di desktop urutannya berubah menjadi Header (1) $\rightarrow$ Accordion Konsumen (2) $\rightarrow$ Journey (3) $\rightarrow$ Financial Summary (4) $\rightarrow$ DynamicActionPanel (5) $\rightarrow$ Payment Table (6). Di header (baris 294–320), tombol Handover PIC dan Cetak SPR/Kwitansi ditumpuk secara vertikal (`flex-col items-stretch`) sehingga mendominasi bagian atas layar mobile. |
| **7. Import tak terpakai & teks debug tertinggal** | **TERKONFIRMASI (100% Valid)** | Di `components/forms/dynamic-action-panel.tsx`: import `Workflow`, `AlertTriangle`, `StepBanner`, dan `summarizeDocuments` tidak digunakan. Di `components/transaksi/panel/step-pemberkasan.tsx`: import `summarizeDocuments` tak terpakai. Di `components/transaksi/panel/step-akad-bast.tsx` baris 626 terdapat baris debug tertinggal: `/* <span className=" fixed -bottom-[0%] w-full h-20 z-999999 bg-yellow-300">anjiirr</span> */`. |

---

## 3. TABEL TEMUAN AUDIT MENYELURUH (POIN 1.2)

Audit berikut mencakup evaluasi viewport 360px (Samsung Galaxy S8/A-series), 390px (iPhone 12/13/14), 430px (iPhone Pro Max), 768px (iPad Mini), dan 1024px+ (Desktop):

| ID | Komponen | Masalah Spesifik & Viewport | Dampak ke User Awam | Severity | Usulan Perbaikan |
|---|---|---|---|---|---|
| **F-01** | `TransactionDetailView` | **Urutan konten berlawanan antar layar (`order-*`)**. Di mobile, ringkasan pembayaran muncul sebelum stepper transaksi. Di desktop, data konsumen muncul sebelum pembayaran. | Pengguna yang berganti perangkat (dari HP ke laptop) bingung karena lokasi informasi berpindah-pindah. Alur kerja tidak linier. | **Tinggi** | Satukan urutan konten di seluruh breakpoint: Header $\rightarrow$ `NextActionCard` $\rightarrow$ Stepper + Panel Langkah $\rightarrow$ Ringkasan Pembayaran $\rightarrow$ Data Konsumen & Unit (Accordion). Hapus seluruh kelas `order-*`. |
| **F-02** | `TransactionDetailView` & `HandoverTransaksiDialog` | **Tombol "Oper PIC Transaksi" mendominasi header mobile**. Dirender sebagai tombol penuh di bawah judul nama konsumen bersama tombol cetak. | Tindakan oper PIC adalah aksi administratif langka, namun di mobile menjadi tombol paling menonjol pertama yang dilihat user. Mengaburkan fokus transaksi. | **Tinggi** | Pindahkan "Oper PIC" dan "Cetak Berkas" ke dalam menu ringkas atau aksi sekunder di header, sehingga header mobile tetap ramping dan fokus ke identitas konsumen & unit. |
| **F-03** | Semua Langkah (`DynamicActionPanel`) | **Ketiadaan Single Focal Point ("Sekarang saya harus ngapain?")**. User harus membaca detail dokumen, status bank, atau kartu pembayaran untuk mencari tahu status transaksi saat ini. | User awam/marketing pemula tidak tahu apa langkah selanjutnya yang harus dilakukan untuk memproses booking konsumen. | **Tinggi** | Tambahkan komponen **`NextActionCard`** di posisi paling atas (di bawah header): 1 kalimat panduan bahasa manusia + 1 tombol CTA utama yang relevan sesuai kondisi transaksi. |
| **F-04** | `TransaksiStepper` | **Stepper kompleks dengan ikon gembok, titik amber, dan istilah "Pratinjau Langkah"**. Mode pratinjau membingungkan pembedaan antara melihat dan mengubah data. | User takut mengklik langkah sebelumnya karena mengira transaksi akan mundur atau datanya terkunci secara permanen. | **Tinggi** | Rancang ulang stepper menjadi **SimpleStepper**: hanya 3 status visual yang ramah (Selesai ✓, Sekarang ●, Belum ○). Hapus ikon gembok dan titik amber. Hapus teks "Pratinjau Langkah". |
| **F-05** | `StickyActionBar` & `StepProsesBank` | **Overflow tombol pada Sticky Action Bar di viewport 360px–390px**. Pada `StepProsesBank`, terdapat 4 tombol (Opsi Lainnya, Rencana Akad, + Bank Lain, Catat Akad) + teks status. | Tombol menumpuk 3–4 baris di layar kecil, menutupi area konten halaman sebesar >140px, melebihi spacer `h-20` (80px). | **Tinggi** | Batasi `StickyActionBar` maksimal **1 Tombol Utama + 1 Tombol "⋯ Lainnya"**. Semua tombol sekunder (Rencana Akad, Tambah Bank, Koreksi) masuk ke sheet bottom yang rapi. |
| **F-06** | `StepProsesBank` | **Duplikasi tombol "Ajukan ke Bank Lain" sebanyak 3 kali** (di header kartu, di empty state, dan di sticky bar). | Membingungkan user karena aksi yang sama muncul berulang-ulang di berbagai sudut layar. | **Sedang** | Hapus duplikasi. Cukup sediakan 1 tombol utama di tempat yang tepat (CTA utama di kartu jika belum ada pengajuan, atau lewat menu sheet jika sudah ada). |
| **F-07** | `StepProsesBank` | **Tabel Riwayat Penggantian Pemohon 8 Kolom di Mobile** (`overflow-x-auto`). Teks NIK dan ID menggunakan `text-[10px]`. | User harus menggeser horizontal secara canggung di layar HP; data terpotong dan sulit dibaca. | **Tinggi** | Ganti tabel menjadi **Kartu/List Riwayat Responsif** yang dilipat dalam Accordion "Riwayat Pergantian Pemohon", menggunakan layout kartu ringkas dengan label jelas. |
| **F-08** | `TransactionFinancialSummary` | **Bocoran tombol "Catat" pada Sheet Mobile bagi pengguna Read-Only** (kondisi `canEdit` tidak dicek pada header sheet). | User read-only (marketing non-PIC) melihat tombol catat, mengkliknya, lalu mengalami error atau kebingungan saat form ditolak. | **Tinggi** | Tambahkan pengecekan ketat `{canEdit && ( <PembayaranModal ... /> )}` pada header sheet mobile. Hapus prop `targetItj` & `targetDp` yang tidak terpakai. |
| **F-09** | `TransactionFinancialSummary` | **Target sentuh tombol filter dan aksi < 44px di mobile**. Tombol "Catat" menggunakan `h-7` (28px), filter chip `py-1` (24px), toggle void kecil. | Sangat sulit ditekan dengan jari jempol pada layar sentuh ponsel; sering salah klik. | **Sedang** | Perbesar target sentuh tombol dan chip interaktif minimal 44px (atau minimum padding area tap 44px). |
| **F-10** | `KprBankCard` | **Penggunaan terlalu banyak warna status dekoratif** (Biru, Ungu, Amber, Indigo, Emerald, Rose). | Menimbulkan polusi visual (*rainbow badge*) sehingga user tidak bisa membedakan status netral dengan status darurat/gagal. | **Sedang** | Terapkan warna semantik ketat: Hijau (SP3K disetujui), Amber (dalam proses bank), Merah (ditolak bank), Slate/Netral (dibatalkan/riwayat). |
| **F-11** | Semua Sheet (`ajukan-kpr`, `catat-akad`, `rencana-jadwal`, dll.) | **Class tidak valid `sm:side-right` dan layout sheet mobile kurang konsisten**. Header tidak selalu sticky dan tombol footer kadang terdorong keluar layar jika konten panjang. | Form di layar HP sering terpotong atau tertutup keyboard virtual; tombol submit tidak terlihat tanpa scroll panjang. | **Sedang** | Standarisasi seluruh sheet menjadi responsive bottom sheet: `max-h-[90dvh]`, header sticky, area formulir scrollable, dan tombol aksi sticky di footer sheet. |
| **F-12** | Seluruh Antarmuka | **Istilah teknis internal tanpa penjelasan** ("SP3K", "BAST", "AJB", "PPJB", "Aktor", "Pemohon Snapshot"). | User awam (konsumen atau staf pemula) tidak memahami arti singkatan dan ragu dalam mengambil keputusan. | **Tinggi** | Terapkan glosarium ramah awam: cantumkan makna jelas terlebih dahulu, lalu singkatan dalam kurung. Contoh: *"Persetujuan Bank (SP3K)"*, *"Serah Terima Kunci (BAST)"*. |
| **F-13** | `StepPemberkasan` | **Bug parameter: `kategoriUnit` dan `isAdvancing` tidak diteruskan oleh `DynamicActionPanel`**. | Tombol "Lanjut ke pembayaran" pada transaksi Cash tidak menampilkan status proses (spinner), dan berkas jatuh ke default kategori. | **Tinggi** | Teruskan `kategoriUnit={kategoriUnit}` dan `isSubmittingAdvance={isAdvancing}` dari `DynamicActionPanel` ke `StepPemberkasan`. |
| **F-14** | `StepAkadBast` | **Komentar debug tertinggal** di baris 626 (`/* <span ...>anjiirr</span> */`). | Mengotori kode produksi dan berpotensi memicu masalah kebersihan kode. | **Rendah** | Hapus baris komentar debug tersebut. |

---

## 4. GLOSARIUM: PADANAN ISTILAH INTERNAL KE BAHASA AWAM

Agar antarmuka dapat dipahami oleh siapa saja tanpa pelatihan rumit, seluruh teks UI wajib menggunakan padanan bahasa Indonesia yang lugas dengan singkatan resmi diletakkan dalam kurung sebagai pelengkap:

| Istilah Internal / Singkatan | Padanan Bahasa Awam yang Dianjurkan | Contoh Penggunaan pada UI |
|---|---|---|
| **SP3K** | **Persetujuan Kredit Bank (SP3K)** | *"Bank BNI telah menerbitkan persetujuan kredit (SP3K)."* |
| **ITJ** | **Tanda Jadi Booking (ITJ)** | *"Sisa tanda jadi booking: Rp 1.000.000"* |
| **BAST** | **Serah Terima Kunci & Unit (BAST)** | *"Selesaikan Serah Terima Unit (BAST)"* |
| **AJB** | **Akad Jual Beli Notaris (AJB)** | *"Jadwal penandatanganan akta jual beli (AJB)"* |
| **PPJB** | **Perjanjian Pengikatan Jual Beli (PPJB)** | *"Pencatatan perjanjian jual beli (PPJB)"* |
| **OTS** | **Survei Lokasi Unit oleh Bank (OTS)** | *"Pihak bank sedang melakukan survei lokasi (OTS)."* |
| **Aktor** | **Petugas / Pengubah** | *"Diubah oleh: [Nama Petugas]"* |
| **Pengajuan Lama / Baru** | **Pengajuan Sebelumnya / Pengajuan Saat Ini** | *"Pengajuan sebelumnya ke BTN (Ditolak)"* |
| **Pratinjau Langkah** | **Melihat Tahap Lain** | *"Anda sedang melihat riwayat berkas sebelumnya"* |
| **Opsi Lainnya** | **Menu Lainnya / Aksi Tambahan** | *"Menu tindakan lainnya (koreksi tahap & pembatalan)"* |
| **Pemohon Snapshot** | **Nama Pemohon saat Pengajuan** | *"Pemohon: Budi Santoso (sesuai pengajuan)*" |
| **Lunas Penuh** | **Sudah Lunas** | Badge hijau: *"Sudah Lunas"* |
| **Belum Lunas** | **Belum Lunas (Sisa: Rp X)** | Badge amber: *"Sisa Tagihan: Rp 15.000.000"* |

---

## 5. STRUKTUR LAYAR MOBILE (WIREFRAME TEKS) PER KONDISI TRANSAKSI

Prinsip Utama: **Satu Layar, Satu Pertanyaan, Satu Tombol Utama.**  
Di setiap kondisi, user langsung disajikan kartu tindakan berikutnya (`NextActionCard`) yang memberitahu kondisi saat ini dan apa tombol aksi utama yang harus ditekan.

```text
┌────────────────────────────────────────────────────────┐
│ [←] Transaksi #1234 · Unit A-12                        │
│ Budi Santoso (KPR) · PIC: Rian Marketing               │
├────────────────────────────────────────────────────────┤
│ 💡 NEXT ACTION CARD (FOKUS UTAMA)                      │
│ [Ikon] Satu kalimat instruksi jelas bahasa manusia     │
│ [ TOMBOL CTA UTAMA (Full Width, Tinggi 44px+)        ] │
├────────────────────────────────────────────────────────┤
│ SIMPLE STEPPER (1 Berkas ✓ ── 2 Bank ● ── 3 Akad ○)   │
├────────────────────────────────────────────────────────┤
│ ISI LANGKAH AKTIF (Form / Checklist / Kartu Bank)      │
├────────────────────────────────────────────────────────┤
│ RINGKASAN PEMBAYARAN (Progress Bar, Terbayar, Sisa)    │
│ [ Lihat Riwayat Pembayaran (3) ]                       │
├────────────────────────────────────────────────────────┤
│ ▼ Data Konsumen & Unit (Klik untuk melihat detail)     │
└────────────────────────────────────────────────────────┘
│ [⋯ Lainnya] [ TOMBOL STICKY UTAMA (44px)             ] │ ← Fixed Bar Bawah
```

### Wireframe Spesifik per Kondisi Transaksi:

#### Kondisi 1: Profil Pemohon KPR Belum Lengkap (Langkah 1 - Pemberkasan)
- **NextActionCard:**
  - Status: ⚠️ *"Data pernikahan & pekerjaan pemohon belum diisi."*
  - Deskripsi: *"Data ini diperlukan untuk menentukan daftar berkas wajib yang harus disiapkan."*
  - CTA Utama: `[ Isi Data Pemohon ]` $\rightarrow$ membuka `ProfileSheet`.
- **Sticky Bar:** `[⋯ Lainnya]` + `[ Lengkapi Data Pemohon ]`

#### Kondisi 2: Berkas Wajib Kurang (Langkah 1 - Pemberkasan)
- **NextActionCard:**
  - Status: 📄 *"Masih ada 3 berkas wajib yang belum diterima."*
  - Deskripsi: *"Centang berkas fisik yang sudah diterima dari konsumen di checklist bawah."*
  - CTA Utama: `[ Lengkapi Berkas di Bawah ]` (scroll ke checklist atau fokus ke item pertama yang belum centang).
- **Sticky Bar:** Teks status: *"Kurang 3 berkas wajib"* | Tombol: `[⋯ Lainnya]` + `[ Ajukan ke Bank (Disabled) ]`

#### Kondisi 3: Berkas Lengkap, Belum Ada Pengajuan Bank (Langkah 1 $\rightarrow$ 2)
- **NextActionCard:**
  - Status: ✅ *"Seluruh berkas persyaratan KPR sudah lengkap!"*
  - Deskripsi: *"Konsumen siap diajukan ke bank mitra untuk memulai proses kredit."*
  - CTA Utama: `[ + Ajukan Berkas ke Bank ]` $\rightarrow$ membuka `AjukanKprSheet`.
- **Sticky Bar:** `[⋯ Lainnya]` + `[ + Ajukan ke Bank ]`

#### Kondisi 4: Pengajuan Bank Sedang Berjalan (Langkah 2 - Analisis / OTS / Wawancara)
- **NextActionCard:**
  - Status: ⏳ *"Berkas sedang diproses oleh 2 bank mitra (BTN & BNI)."*
  - Deskripsi: *"Pantau proses wawancara dan survei bank. Perbarui status bank jika ada progres."*
  - CTA Utama: `[ Perbarui Status Bank ]` (highlight kartu bank terkait).
- **Sticky Bar:** `[⋯ Lainnya]` + `[ + Tambah Bank Mitra ]`

#### Kondisi 5: Bank Menyetujui Kredit (SP3K Terbit)
- **NextActionCard:**
  - Status: 🎉 *"Bank BTN telah menyetujui KPR konsumen (SP3K Terbit)!"*
  - Deskripsi: *"Jadwalkan dan catat penandatanganan akad kredit bersama notaris."*
  - CTA Utama: `[ Catat Akad Kredit Resmi ]` $\rightarrow$ membuka `CatatAkadSheet`.
- **Sticky Bar:** `[⋯ Lainnya]` + `[ Catat Akad Kredit ]`

#### Kondisi 6: Semua Pengajuan Bank Ditolak (Perlu Ganti Pemohon)
- **NextActionCard:**
  - Status: 🛑 *"Seluruh pengajuan bank pemohon saat ini telah ditolak."*
  - Deskripsi: *"Anda dapat mengganti pemohon KPR transaksi dengan anggota keluarga lain untuk memulai pengajuan baru."*
  - CTA Utama: `[ Ganti Pemohon KPR ]` $\rightarrow$ membuka `GantiPemohonSheet`.
- **Sticky Bar:** `[⋯ Lainnya]` + `[ Ganti Pemohon KPR ]`

#### Kondisi 7: Transaksi Cash Belum Lunas (Langkah 2 - Pembayaran)
- **NextActionCard:**
  - Status: 💳 *"Menunggu pembayaran konsumen. Sisa tagihan: Rp 45.000.000."*
  - Deskripsi: *"Catat mutasi transfer atau setoran tunai konsumen setelah diverifikasi kasir."*
  - CTA Utama: `[ + Catat Pembayaran Baru ]` $\rightarrow$ membuka `PembayaranModal`.
- **Sticky Bar:** `[⋯ Lainnya]` + `[ + Catat Pembayaran ]`

#### Kondisi 8: Transaksi Cash Lunas 100% (Langkah 2 $\rightarrow$ 3)
- **NextActionCard:**
  - Status: ✨ *"Pembayaran unit sudah lunas 100%!"*
  - Deskripsi: *"Konsumen telah melunasi seluruh kewajiban pembayaran. Siap untuk penandatanganan Akta Jual Beli (AJB)."*
  - CTA Utama: `[ Catat Akad Jual Beli (AJB) ]` $\rightarrow$ membuka `CatatAkadSheet`.
- **Sticky Bar:** `[⋯ Lainnya]` + `[ Catat Akad (AJB) ]`

#### Kondisi 9: Akad Selesai, Proses Serah Terima (Langkah 3 - BAST)
- **NextActionCard:**
  - Status: 🏠 *"Akad telah selesai dicatat. Lakukan inspeksi fisik sebelum serah terima unit."*
  - Deskripsi: *"Periksa kelayakan 8 item bangunan dan pastikan kunci unit siap diserahkan ke konsumen."*
  - CTA Utama: `[ Selesaikan Serah Terima (BAST) ]` $\rightarrow$ konfirmasi dan catat BAST.
- **Sticky Bar:** `[⋯ Lainnya]` + `[ Selesaikan Serah Terima (BAST) ]`

#### Kondisi 10: Transaksi Selesai (BAST Terbit / Terminal)
- **NextActionCard (Banner Hijau Tenang):**
  - Status: 🏆 *"Transaksi Selesai — Unit Telah Diserahterimakan (BAST)"*
  - Deskripsi: *"Unit telah resmi diserahkan kepada konsumen pada [Tanggal BAST]. Seluruh proses administrasi telah selesai."*
  - CTA Utama: *Tidak ada aksi mutasi.* Hanya tombol `[ Unduh Berkas / Kwitansi ]`.
- **Sticky Bar:** *Sembunyi otomatis (tidak dirender).*

#### Kondisi 11: Transaksi Dibatalkan (BATAL / Terminal)
- **NextActionCard (Banner Abu-abu/Rose Tenang):**
  - Status: ⛔ *"Transaksi Dibatalkan"*
  - Deskripsi: *"Transaksi ini telah dibatalkan pada [Tanggal Batal]. Alasan pembatalan: [Catatan Admin]."*
  - CTA Utama: *Tidak ada aksi mutasi.*
- **Sticky Bar:** *Sembunyi otomatis (tidak dirender).*

#### Kondisi 12: Pengguna Read-Only (Marketing Lain / Non-PIC)
- **NextActionCard:**
  - Status: 👁️ *"Mode Pantauan (Hanya Baca)"*
  - Deskripsi: *"Transaksi ini ditangani oleh PIC [Nama PIC]. Anda hanya dapat melihat progres berkas dan status pembayaran."*
  - CTA Utama: *Sembunyikan tombol mutasi data.*
- **Sticky Bar:** *Sembunyi otomatis atau hanya tombol informasi non-mutasi.*

---

## 6. RENCANA IMPLEMENTASI BERTAHAP & PENGUJIAN

Perubahan akan dilakukan secara modular per tahap untuk memastikan stabilitas kode, kelulusan `tsc --noEmit`, ESLint, dan build:

### Tahap 1: Fondasi Komponen Dasar, Tokens & A11y
- **File Terdampak:**
  - `components/transaksi/panel/next-action-card.tsx` (File baru)
  - `components/transaksi/panel/sticky-action-bar.tsx` (Refactor)
  - `components/transaksi/panel/transaksi-stepper.tsx` (Refactor jadi SimpleStepper)
  - `components/transaksi/panel/unified-action-sheet.tsx` (File baru: sheet terpadu untuk tombol "⋯ Lainnya")
- **Tujuan Desain:**
  - Membangun `NextActionCard` sebagai mesin status tunggal ramah awam.
  - Membatasi `StickyActionBar` menjadi maksimal 1 CTA utama + 1 tombol menu "⋯ Lainnya" (tinggi $\ge$ 44px, safe-area inset bottom, spacer dinamis).
  - Menyederhanakan stepper hanya dengan 3 status visual (✓, ●, ○), tanpa ikon gembok membingungkan.

### Tahap 2: Restrukturisasi Header, Urutan Layar & Accordion Konsumen
- **File Terdampak:**
  - `components/shared/transaction-detail-view.tsx`
  - `components/shared/transaction-customer-unit-accordions.tsx`
  - `components/forms/quick-print-actions.tsx`
  - `components/forms/handover-dialog.tsx`
- **Tujuan Desain:**
  - Menghapus seluruh kelas `order-*` agar urutan layar seragam di mobile & desktop (Header $\rightarrow$ NextActionCard $\rightarrow$ Stepper + Panel $\rightarrow$ Pembayaran $\rightarrow$ Data Konsumen).
  - Merampingkan header mobile: tombol Oper PIC dan Cetak SPR/Kwitansi dirapikan ke dalam dropdown/sheet header tanpa menumpuk.
  - Mengubah ringkasan konsumen & unit menjadi ringkasan satu baris di header dengan modal/accordion detail yang bersih.

### Tahap 3: Pembenahan Langkah 1 (Pemberkasan) & Perbaikan Bug Terkait
- **File Terdampak:**
  - `components/forms/dynamic-action-panel.tsx`
  - `components/transaksi/panel/step-pemberkasan.tsx`
  - `components/transaksi/panel/profile-sheet.tsx`
- **Tujuan Desain:**
  - Meneruskan prop `kategoriUnit` dan `isAdvancing` (`isSubmittingAdvance`) ke `StepPemberkasan`.
  - Mengintegrasikan `NextActionCard` pada langkah pemberkasan.
  - Memastikan tombol sticky hanya 1 tombol utama ("Ajukan ke Bank" atau "Lanjut ke Pembayaran") + "⋯ Lainnya".

### Tahap 4: Pembenahan Langkah 2 KPR (Proses Bank) & Eliminasi Duplikasi
- **File Terdampak:**
  - `components/transaksi/panel/step-proses-bank.tsx`
  - `components/transaksi/panel/kpr-bank-card.tsx`
  - `components/transaksi/panel/ajukan-kpr-sheet.tsx`
- **Tujuan Desain:**
  - Menghapus duplikasi tombol "Ajukan ke Bank Lain" (dari 3 tombol menjadi 1 aksi terpusat).
  - Mengganti tabel 8 kolom riwayat penggantian pemohon menjadi kartu list responsif dalam accordion.
  - Menyederhanakan badge status perbankan dengan warna semantik ketat (menghilangkan warna dekoratif).
  - Memastikan sticky bar bersih: hanya tombol utama ("Catat Akad Kredit" atau tombol status) + "⋯ Lainnya".

### Tahap 5: Pembenahan Pembayaran & Langkah 2 Cash
- **File Terdampak:**
  - `components/shared/transaction-financial-summary.tsx`
  - `components/transaksi/panel/step-pembayaran.tsx`
  - `components/forms/pembayaran-modal.tsx`
- **Tujuan Desain:**
  - Memperbaiki bug keamanan UI: tombol "Catat" di header sheet mobile wajib memeriksa `canEdit`.
  - Membersihkan prop tak terpakai `targetItj` & `targetDp`.
  - Memperbesar touch target tombol dan filter riwayat pembayaran minimal 44px.
  - Memastikan kartu pembayaran mobile tampil padat dan informatif.

### Tahap 6: Pembenahan Langkah 3 (Akad & BAST) & Standardisasi Seluruh Sheet
- **File Terdampak:**
  - `components/transaksi/panel/step-akad-bast.tsx`
  - `components/transaksi/panel/catat-akad-sheet.tsx`
  - `components/transaksi/panel/rencana-jadwal-sheet.tsx`
  - `components/transaksi/panel/ganti-pemohon-sheet.tsx`
  - `components/transaksi/panel/other-options-sheet.tsx`
- **Tujuan Desain:**
  - Menghilangkan komentar debug tertinggal di `step-akad-bast.tsx`.
  - Menstandarisasi seluruh sheet dengan prop `side="bottom"` di mobile dan `side="right"` di desktop dengan safe-scroll container (`max-h-[90dvh]`).
  - Memastikan alur konfirmasi BAST jelas dan tidak merusak data.

### Tahap 7: Pembersihan Akhir, Audit Aksesibilitas & Verifikasi Build
- **File Terdampak:** Seluruh file terkait pembersihan import tak terpakai.
- **Tujuan Desain:**
  - Menghapus seluruh import tak terpakai (`Workflow`, `AlertTriangle`, `StepBanner`, dll.).
  - Memastikan `aria-label` terpasang pada semua kontrol tombol ikon.
  - Menjalankan `tsc --noEmit`, ESLint, Vitest unit suite (265 tests), dan Next.js production build (`next build`).

---

## 7. CHECKLIST MANUAL TEST PER PERAN & PER KONDISI

Verifikasi fungsional pasca-implementasi akan dievaluasi menggunakan matriks berikut:

| No | Peran Pengguna | Kondisi Transaksi | Hasil yang Diharapkan |
|---|---|---|---|
| 1 | **Marketing PIC** | Profil Belum Lengkap (KPR) | Tampil `NextActionCard` meminta isi profil; tombol utama membuka `ProfileSheet`; touch target $\ge 44\text{px}$. |
| 2 | **Marketing PIC** | Berkas Kurang (KPR) | Tampil kekurangan berkas; tombol "Ajukan ke Bank" disable dengan keterangan jelas; sticky bar rapi. |
| 3 | **Marketing PIC** | Berkas Lengkap (KPR) | Tampil `NextActionCard` siap ajukan; tombol "Ajukan ke Bank" aktif dan membuka sheet pilihan bank. |
| 4 | **Marketing PIC** | Proses Bank Berjalan | Kartu bank tampil rapi; tidak ada overflow tombol; riwayat pemohon berbentuk kartu/list (bukan tabel 8 kolom). |
| 5 | **Marketing PIC** | SP3K Terbit | Tampil `NextActionCard` hijau "Siap Akad"; tombol utama "Catat Akad Kredit" aktif. |
| 6 | **Marketing PIC** | Semua Bank Ditolak | Tampil notifikasi seluruh bank menolak; tombol utama "Ganti Pemohon KPR" aktif dan mengarahkan ke form. |
| 7 | **Marketing PIC** | Cash Menunggu Pelunasan | Tampil sisa tagihan; tombol "Catat Pembayaran" aktif; progress bar akurat. |
| 8 | **Marketing PIC** | Cash Lunas 100% | Tampil `NextActionCard` lunas; tombol utama "Catat Akad (AJB)" aktif. |
| 9 | **Marketing PIC** | Akad Selesai $\rightarrow$ BAST | Tampil checklist fisik 8 item; setelah tercentang tombol BAST aktif dengan konfirmasi modal. |
| 10 | **Marketing PIC** | Selesai (BAST) / Batal | Tampil banner status terminal tenang; seluruh tombol mutasi dan sticky bar disembunyikan. |
| 11 | **Marketing Non-PIC** | Semua Kondisi | Banner mode "Hanya Baca"; seluruh tombol mutasi (termasuk tombol Catat di Sheet Pembayaran) tidak muncul. |
| 12 | **Admin** | Semua Kondisi | Memiliki hak edit penuh, akses tombol Catat Pembayaran, Oper PIC, dan menu koreksi tahap. |
| 13 | **Manager** | Semua Kondisi | Dapat memantau seluruh proses, mencatat pembayaran, dan melihat visualisasi Transaction Journey. |

---
*Dokumen audit ini siap menjadi acuan resmi pelaksanaan FASE 2 setelah persetujuan pemilik produk.*

