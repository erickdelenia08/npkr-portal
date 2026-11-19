import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { generateSprDocx } from "@/lib/doc-generator/docx-generator";
import { format } from "date-fns";
import { id } from "date-fns/locale";

/** 166000000 -> "Rp. 166.000.000" (format sesuai dokumen SPR). Nilai 0/kosong -> "-" */
function formatRupiah(value: unknown): string {
  const n = Math.round(Number(value ?? 0));
  if (!n) return "-";
  return `Rp. ${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** Angka luas: 36, "36.00" -> "36"; 36.5 -> "36.5" */
function formatArea(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : String(value);
}

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const sprIdParam = searchParams.get("sprId");
    const transactionIdParam = searchParams.get("transactionId");

    if (!sprIdParam && !transactionIdParam) {
      return new NextResponse("Parameter sprId atau transactionId diperlukan", { status: 400 });
    }

    let spr = null;

    if (sprIdParam) {
      const sprId = parseInt(sprIdParam, 10);
      if (isNaN(sprId)) {
        return new NextResponse("sprId harus berupa angka", { status: 400 });
      }
      spr = await prisma.spr.findUnique({
        where: { id: sprId },
      });
    } else if (transactionIdParam) {
      const transactionId = parseInt(transactionIdParam, 10);
      if (isNaN(transactionId)) {
        return new NextResponse("transactionId harus berupa angka", { status: 400 });
      }
      // Cari SPR aktif untuk transaksi ini
      spr = await prisma.spr.findUnique({
        where: { active_transaksi_id: transactionId },
      });

      if (!spr) {
        // Fallback ke SPR terbaru jika ada
        spr = await prisma.spr.findFirst({
          where: { transaksi_id: transactionId },
          orderBy: { created_at: "desc" },
        });
      }
    }

    if (!spr) {
      return new NextResponse(
        "Dokumen SPR belum diterbitkan untuk transaksi ini. Silakan terbitkan SPR terlebih dahulu.",
        { status: 404 }
      );
    }

    // Tempat/Tanggal Lahir Pemohon -> "Jember, 12-06-2001"
    let customerTtl = "-";
    if (spr.tempat_lahir_pemohon || spr.tgl_lahir_pemohon) {
      const place = spr.tempat_lahir_pemohon || "";
      const date = spr.tgl_lahir_pemohon
        ? format(new Date(spr.tgl_lahir_pemohon), "dd-MM-yyyy")
        : "";
      customerTtl = place && date ? `${place}, ${date}` : place || date || "-";
    }

    // Tanggal terbit surat -> "04 Agustus 2026"
    const dateFormatted = format(new Date(spr.tanggal_terbit), "dd MMMM yyyy", { locale: id });

    // Parsing blok & nomor unit
    let blockName = spr.blok;
    let unitNumber: string | number = spr.nomor_unit || "";
    if (!unitNumber && spr.blok.includes("-")) {
      const parts = spr.blok.split("-");
      blockName = parts[0];
      unitNumber = parts.slice(1).join("-");
    }

    // Housing Type (SUBSIDI / KOMERSIL / null)
    const housingType: "SUBSIDI" | "KOMERSIL" | null =
      spr.kategori_tipe === "SUBSIDI"
        ? "SUBSIDI"
        : spr.kategori_tipe === "KOMERSIL"
        ? "KOMERSIL"
        : null;

    const tenor = spr.tenor_bulan ? String(spr.tenor_bulan) : "-";

    const docxBuffer = await generateSprDocx({
      sprNumber: spr.nomor_spr,
      dateFormatted,

      // Sumber Utama SPR adalah identitas Pemohon KPR
      customerName: spr.nama_pemohon,
      customerNik: spr.nik_pemohon,
      customerTtl,
      customerAddress: spr.alamat_pemohon || "-",
      customerPhone: spr.no_hp_pemohon || "-",

      projectName: "New Puri Kencana Regency",
      blockName,
      unitNumber,
      landArea: formatArea(spr.luas_tanah),
      buildingArea: formatArea(spr.luas_bangunan),
      housingType,

      agreedPriceFormatted: formatRupiah(spr.harga_deal),
      dpFormatted: formatRupiah(spr.target_dp),
      kprFormatted: formatRupiah(spr.plafond_kpr),
      tenor,
    });

    const safeSprNumber = spr.nomor_spr.replace(/[\/\\]/g, "-");
    const filename = `SPR-${safeSprNumber}-${spr.blok}.docx`;

    return new NextResponse(new Uint8Array(docxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    console.error("Error generating SPR docx:", error);
    const errorMessage = error instanceof Error ? error.message : "Internal Server Error";
    return new NextResponse(errorMessage, { status: 500 });
  }
}
