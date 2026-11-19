"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  FileText,
  Search,
  Download,
  Eye,
  Filter,
  CheckCircle2,
  RefreshCw,
  XCircle,
  Loader2,
  Calendar,
  Building,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { StatusSpr } from "@/generated/prisma/client";

export interface SprRegisterRow {
  id: number;
  nomor_spr: string;
  transaksi_id: number;
  pemohon_id: number;
  status: StatusSpr;
  tanggal_terbit: Date | string;
  nama_pemohon: string;
  nik_pemohon: string;
  no_hp_pemohon: string | null;
  alamat_pemohon: string | null;
  tempat_lahir_pemohon: string | null;
  tgl_lahir_pemohon: Date | string | null;
  pekerjaan_pemohon: string | null;
  nama_pembeli: string;
  nik_pembeli: string;
  unit_id: number;
  blok: string;
  nomor_unit: string | null;
  nama_tipe: string;
  kategori_tipe: string;
  luas_bangunan: number | null;
  luas_tanah: number | null;
  harga_deal: number | string | { toString(): string };
  target_dp: number | string | { toString(): string };
  target_itj: number | string | { toString(): string } | null;
  plafond_kpr: number | string | { toString(): string } | null;
  tenor_bulan: number | null;
  created_at: Date | string;
  created_by: {
    id: number;
    nama: string;
  };
  transaksi?: {
    id: number;
    status?: string;
    tahap_detail?: string;
  } | null;
}

interface ManagerSprTableProps {
  initialData: SprRegisterRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function formatRupiah(val: unknown): string {
  if (val == null) return "-";
  const num = typeof val === "number" ? val : Number(val.toString());
  if (isNaN(num)) return "-";
  return `Rp ${num.toLocaleString("id-ID")}`;
}

export function ManagerSprTable({
  initialData,
  total,
  page,
  limit,
  totalPages,
}: ManagerSprTableProps) {
  const [items, setItems] = useState<SprRegisterRow[]>(initialData);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSpr, setSelectedSpr] = useState<SprRegisterRow | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  // Client-side quick filter
  const filteredItems = items.filter((item) => {
    if (filterStatus !== "ALL" && item.status !== filterStatus) {
      return false;
    }
    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase();
      const matchNomor = item.nomor_spr.toLowerCase().includes(q);
      const matchPemohon = item.nama_pemohon.toLowerCase().includes(q);
      const matchNik = item.nik_pemohon.includes(q);
      const matchPembeli = item.nama_pembeli.toLowerCase().includes(q);
      const matchBlok = item.blok.toLowerCase().includes(q);
      return matchNomor || matchPemohon || matchNik || matchPembeli || matchBlok;
    }
    return true;
  });

  const handleDownload = async (spr: SprRegisterRow) => {
    try {
      setDownloadingId(spr.id);
      const toastId = toast.loading(`Mengunduh dokumen SPR ${spr.nomor_spr}...`);

      const res = await fetch(`/api/documents/spr?sprId=${spr.id}`);
      if (!res.ok) {
        const errText = await res.text();
        toast.dismiss(toastId);
        throw new Error(errText || "Gagal mengunduh dokumen SPR.");
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SPR-${spr.nomor_spr.replace(/[\/\\]/g, "-")}-${spr.blok}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      toast.success("Dokumen SPR berhasil diunduh!", { id: toastId });
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Terjadi kesalahan saat mengunduh.");
    } finally {
      setDownloadingId(null);
    }
  };

  const getStatusBadge = (status: StatusSpr) => {
    switch (status) {
      case "AKTIF":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" /> Aktif
          </span>
        );
      case "DIGANTIKAN":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <RefreshCw className="w-3 h-3" /> Digantikan
          </span>
        );
      case "DIBATALKAN":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3 h-3" /> Dibatalkan
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  return (
    <div className="space-y-4">
      {/* Search and Filters Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-lg border border-mist shadow-subtle">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nomor SPR, nama pemohon, NIK, blok..."
            className="pl-9 text-xs h-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <Select value={filterStatus} onValueChange={(val) => setFilterStatus(val ?? "ALL")}>
            <SelectTrigger className="w-[160px] text-xs h-9">
              <Filter className="w-3.5 h-3.5 mr-1.5 text-slate" />
              <SelectValue placeholder="Status SPR" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" className="text-xs">Semua Status</SelectItem>
              <SelectItem value="AKTIF" className="text-xs">Aktif</SelectItem>
              <SelectItem value="DIGANTIKAN" className="text-xs">Digantikan</SelectItem>
              <SelectItem value="DIBATALKAN" className="text-xs">Dibatalkan</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Main Register Table */}
      <div className="bg-white rounded-lg border border-mist shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-bone/40">
              <TableRow>
                <TableHead className="text-xs font-bold text-carbon-ink w-[180px]">Nomor SPR</TableHead>
                <TableHead className="text-xs font-bold text-carbon-ink">Tanggal Terbit</TableHead>
                <TableHead className="text-xs font-bold text-carbon-ink">Pemohon KPR (SPR)</TableHead>
                <TableHead className="text-xs font-bold text-carbon-ink">Pembeli (Customer)</TableHead>
                <TableHead className="text-xs font-bold text-carbon-ink">Unit & Tipe</TableHead>
                <TableHead className="text-xs font-bold text-carbon-ink text-center">Status</TableHead>
                <TableHead className="text-xs font-bold text-carbon-ink">Diterbitkan Oleh</TableHead>
                <TableHead className="text-xs font-bold text-carbon-ink text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-slate text-xs">
                    Tidak ada catatan SPR yang ditemukan sesuai filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((row) => (
                  <TableRow key={row.id} className="hover:bg-bone/20 text-xs">
                    <TableCell className="font-mono font-bold text-deep-teal">
                      {row.nomor_spr}
                    </TableCell>
                    <TableCell className="text-slate">
                      {format(new Date(row.tanggal_terbit), "dd MMM yyyy", { locale: id })}
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-carbon-ink">{row.nama_pemohon}</div>
                      <div className="text-[11px] text-slate font-mono">NIK: {row.nik_pemohon}</div>
                    </TableCell>
                    <TableCell>
                      <div className="text-carbon-ink">{row.nama_pembeli}</div>
                      <div className="text-[11px] text-slate font-mono">NIK: {row.nik_pembeli}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-mono font-bold text-carbon-ink">{row.blok}</div>
                      <div className="text-[11px] text-slate">{row.nama_tipe} ({row.kategori_tipe})</div>
                    </TableCell>
                    <TableCell className="text-center">
                      {getStatusBadge(row.status)}
                    </TableCell>
                    <TableCell className="text-slate">
                      {row.created_by.nama}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedSpr(row);
                            setIsDetailOpen(true);
                          }}
                          className="h-7 w-7 p-0 text-slate hover:text-carbon-ink"
                          title="Lihat Snapshot Data"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={downloadingId === row.id}
                          onClick={() => handleDownload(row)}
                          className="h-7 text-xs px-2 text-deep-teal border-mist hover:bg-bone"
                          title="Unduh Berkas Word"
                        >
                          {downloadingId === row.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5 mr-1" />
                          )}
                          Docx
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-mist/80 bg-bone/20 flex items-center justify-between text-xs text-slate">
          <span>Menampilkan {filteredItems.length} dari total {total} dokumen SPR</span>
        </div>
      </div>

      {/* Detail Snapshot Modal */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedSpr && (
            <div className="space-y-5">
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-teal-50 text-deep-teal flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <DialogTitle className="text-base font-bold text-carbon-ink">
                      Snapshot Dokumen SPR — {selectedSpr.nomor_spr}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-slate">
                      Catatan snapshot statis identitas dan finansial saat SPR diterbitkan.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              {/* Status and Meta Banner */}
              <div className="p-3.5 rounded-lg bg-bone/60 border border-mist flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate">Status Dokumen:</span>
                  {getStatusBadge(selectedSpr.status)}
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-slate" />
                  <span className="text-slate">Tanggal Terbit:</span>
                  <span className="font-semibold text-carbon-ink">
                    {format(new Date(selectedSpr.tanggal_terbit), "dd MMMM yyyy", { locale: id })}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/manager/transaksi/${selectedSpr.transaksi_id}`}
                    className="text-deep-teal font-semibold hover:underline"
                  >
                    Buka Transaksi #{selectedSpr.transaksi_id} →
                  </Link>
                </div>
              </div>

              {/* Snapshot Content Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Kolom 1: Identitas Pemohon KPR (Primary Snapshot) */}
                <div className="p-4 rounded-lg border border-mist space-y-2.5 bg-white">
                  <div className="flex items-center gap-1.5 pb-2 border-b border-mist text-deep-teal font-bold">
                    <User className="w-4 h-4" />
                    <span>Pemohon KPR (Pihak Pemesan SPR)</span>
                  </div>
                  <div>
                    <span className="text-slate block text-[11px]">Nama Pemohon</span>
                    <span className="font-semibold text-carbon-ink text-sm block">
                      {selectedSpr.nama_pemohon}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate block text-[11px]">NIK</span>
                    <span className="font-mono text-carbon-ink block">
                      {selectedSpr.nik_pemohon}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate block text-[11px]">No. Handphone / WhatsApp</span>
                    <span className="font-mono text-carbon-ink block">
                      {selectedSpr.no_hp_pemohon || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate block text-[11px]">Alamat</span>
                    <span className="text-carbon-ink block">
                      {selectedSpr.alamat_pemohon || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate block text-[11px]">Tempat, Tanggal Lahir</span>
                    <span className="text-carbon-ink block">
                      {selectedSpr.tempat_lahir_pemohon || "-"}{selectedSpr.tgl_lahir_pemohon ? `, ${format(new Date(selectedSpr.tgl_lahir_pemohon), "dd-MM-yyyy")}` : ""}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate block text-[11px]">Pekerjaan</span>
                    <span className="text-carbon-ink block">
                      {selectedSpr.pekerjaan_pemohon || "-"}
                    </span>
                  </div>
                </div>

                {/* Kolom 2: Unit & Finansial */}
                <div className="p-4 rounded-lg border border-mist space-y-2.5 bg-white">
                  <div className="flex items-center gap-1.5 pb-2 border-b border-mist text-indigo-600 font-bold">
                    <Building className="w-4 h-4" />
                    <span>Unit & Snapshot Finansial</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate block text-[11px]">Blok & Nomor</span>
                      <span className="font-mono font-bold text-sm text-carbon-ink block">
                        {selectedSpr.blok} {selectedSpr.nomor_unit ? `No. ${selectedSpr.nomor_unit}` : ""}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate block text-[11px]">Tipe Properti</span>
                      <span className="font-semibold text-carbon-ink block">
                        {selectedSpr.nama_tipe} ({selectedSpr.kategori_tipe})
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate block text-[11px]">Luas Tanah / Bangunan</span>
                      <span className="text-carbon-ink block">
                        {selectedSpr.luas_tanah || "-"} m² / {selectedSpr.luas_bangunan || "-"} m²
                      </span>
                    </div>
                    <div>
                      <span className="text-slate block text-[11px]">Tenor KPR</span>
                      <span className="text-carbon-ink block">
                        {selectedSpr.tenor_bulan ? `${selectedSpr.tenor_bulan} Bulan` : "-"}
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-mist/80 space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-slate">Harga Kesepakatan (Deal):</span>
                      <span className="font-mono font-bold text-carbon-ink">{formatRupiah(selectedSpr.harga_deal)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate">Target Uang Muka (DP):</span>
                      <span className="font-mono text-carbon-ink">{formatRupiah(selectedSpr.target_dp)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate">Plafond KPR:</span>
                      <span className="font-mono font-bold text-deep-teal">{formatRupiah(selectedSpr.plafond_kpr)}</span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-mist/80">
                    <span className="text-slate block text-[11px]">Pembeli Transaksi (Customer):</span>
                    <span className="font-semibold text-carbon-ink block">
                      {selectedSpr.nama_pembeli} (NIK: {selectedSpr.nik_pembeli})
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons in Modal */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-mist">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsDetailOpen(false)}
                  className="text-xs"
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={downloadingId === selectedSpr.id}
                  onClick={() => handleDownload(selectedSpr)}
                  className="text-xs bg-deep-teal hover:bg-deep-teal/90 text-white"
                >
                  {downloadingId === selectedSpr.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Unduh Dokumen Word (.docx)
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
