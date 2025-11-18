"use client";
import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, AlignmentType, WidthType } from "docx";
import { jsPDF } from "jspdf";

type ActionItem = { deskripsi: string; pic: string; due: string };

type Notulen = {
  judul: string;
  tanggal: string;
  waktu: string;
  lokasi: string;
  pemimpin: string;
  peserta: string;
  agenda: string;
  ringkasan: string;
  keputusan: string;
  tindakLanjut: string;
  actionItems: ActionItem[];
};

type AiResult = {
  improvedText: string;
  structure?: Partial<Notulen> & { actionItems?: string[] };
  tips?: string[];
};

export default function Home() {
  const [notulen, setNotulen] = useState<Notulen>({
    judul: "",
    tanggal: "",
    waktu: "",
    lokasi: "",
    pemimpin: "",
    peserta: "",
    agenda: "",
    ringkasan: "",
    keputusan: "",
    tindakLanjut: "",
    actionItems: [],
  });
  const [aiResult, setAiResult] = useState<AiResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [] = useState<Blob[]>([]);

  const required: (keyof Notulen)[] = ["judul", "tanggal", "waktu", "ringkasan"];
  const hasError = (field: keyof Notulen) => required.includes(field) && !notulen[field].trim();

  const toPretty = (n: Notulen) => {
    const clean = (s: string) => s.trim().replace(/\s+/g, " ");
    const block = (title: string, content: string) => `\n${title}:\n${content}`;
    return [
      `Judul: ${clean(n.judul)}`,
      `Tanggal/Waktu: ${clean(n.tanggal || "-")} ${clean(n.waktu || "")}`,
      `Lokasi: ${clean(n.lokasi || "-")}`,
      `Pemimpin: ${clean(n.pemimpin || "-")}`,
      block("Peserta", clean(n.peserta || "-")),
      block("Agenda", clean(n.agenda || "-")),
      block("Ringkasan", clean(n.ringkasan || "-")),
      block("Keputusan", clean(n.keputusan || "-")),
      block("Tindak Lanjut", clean(n.tindakLanjut || "-")),
      n.actionItems.length
        ? `\nDaftar Aksi:\n${n.actionItems
            .map((it, idx) => `${idx + 1}. ${clean(it.deskripsi)} | PIC: ${clean(it.pic || "-")} | Tenggat: ${clean(it.due || "-")}`)
            .join("\n")}`
        : "",
    ].join("\n");
  };

  const applyTemplate = (id: string) => {
    if (id === "koordinasi") {
      setNotulen((p) => ({
        ...p,
        judul: p.judul || "Rapat Koordinasi",
        agenda: p.agenda || "Update progres, hambatan, rencana aksi",
        keputusan: p.keputusan || "",
        tindakLanjut: p.tindakLanjut || "",
      }));
      Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Template Koordinasi diterapkan", timer: 1500, showConfirmButton: false });
    } else if (id === "evaluasi") {
      setNotulen((p) => ({
        ...p,
        judul: p.judul || "Rapat Evaluasi",
        agenda: p.agenda || "Evaluasi target, gap, perbaikan",
        keputusan: p.keputusan || "",
        tindakLanjut: p.tindakLanjut || "",
      }));
      Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Template Evaluasi diterapkan", timer: 1500, showConfirmButton: false });
    }
  };

  const updateField = (field: keyof Notulen) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setNotulen((prev) => ({ ...prev, [field]: e.target.value }));

  const submitAi = async () => {
    setLoading(true);
    setError(null);
    try {
      for (const f of required) {
        if (!notulen[f].trim()) {
          Swal.fire({ icon: "error", title: "Lengkapi field wajib", text: "Judul, Tanggal, Waktu, Ringkasan" });
          throw new Error("Lengkapi field wajib terlebih dahulu");
        }
      }
      const res = await fetch("/api/correct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notulen }),
      });
      const data = (await res.json()) as { result?: AiResult; error?: string };
      if (!res.ok || !data.result) {
        throw new Error(data.error || "Gagal memproses notulen");
      }
      setAiResult(data.result);
      if (data.result.structure) {
        setNotulen((prev) => ({ ...prev, ...data.result.structure }));
        const items = (data.result.structure as { actionItems?: string[] }).actionItems;
        if (items && Array.isArray(items)) {
          const parsed = items.map((s) => {
            const parts = s.split("|").map((p) => p.trim());
            const [d = "", pic = "", due = ""] = parts;
            return { deskripsi: d, pic, due };
          });
          setNotulen((prev) => ({ ...prev, actionItems: parsed }));
        }
      }
      Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Notulen diperbaiki", timer: 1500, showConfirmButton: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan tak terduga";
      Swal.fire({ icon: "error", title: "Gagal", text: message });
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(toPretty(notulen));
      Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Disalin ke clipboard", timer: 1500, showConfirmButton: false });
    } catch {
      Swal.fire({ icon: "error", title: "Gagal", text: "Gagal menyalin teks" });
    }
  };

  const downloadTxt = () => {
    const blob = new Blob([toPretty(notulen)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${notulen.judul || "notulen"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    Swal.fire({ toast: true, position: "top-end", icon: "success", title: "File .txt dibuat", timer: 1500, showConfirmButton: false });
  };

  const downloadDocx = async () => {
    const title = notulen.judul || "Notulen Rapat";
    const metaRows = [
      ["Judul", title],
      ["Tanggal", notulen.tanggal || "-"],
      ["Waktu", notulen.waktu || "-"],
      ["Lokasi", notulen.lokasi || "-"],
      ["Pemimpin", notulen.pemimpin || "-"],
    ];
    const pesertaList = (notulen.peserta || "").split(",").map((s) => s.trim()).filter(Boolean);
    const keputusanList = (notulen.keputusan || "").split(/\n|\r/).map((s) => s.trim()).filter(Boolean);
    const tindakList = (notulen.tindakLanjut || "").split(/\n|\r/).map((s) => s.trim()).filter(Boolean);

    const doc = new Document({
      sections: [
        {
          properties: { },
          children: [
            new Paragraph({ text: title, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
            new Paragraph({ text: "", spacing: { before: 200, after: 200 } }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: metaRows.map(([k, v]) => new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: k, bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ text: v })] }),
                ],
              })),
            }),
            new Paragraph({ text: "Peserta", heading: HeadingLevel.HEADING_1 }),
            ...(pesertaList.length
              ? pesertaList.map((p) => new Paragraph({ text: `• ${p}` }))
              : [new Paragraph({ text: "-" })]),
            new Paragraph({ text: "Agenda", heading: HeadingLevel.HEADING_1 }),
            new Paragraph({ text: notulen.agenda || "-" }),
            new Paragraph({ text: "Ringkasan", heading: HeadingLevel.HEADING_1 }),
            new Paragraph({ text: notulen.ringkasan || "-" }),
            new Paragraph({ text: "Keputusan", heading: HeadingLevel.HEADING_1 }),
            ...(keputusanList.length
              ? keputusanList.map((k) => new Paragraph({ text: `• ${k}` }))
              : [new Paragraph({ text: "-" })]),
            new Paragraph({ text: "Tindak Lanjut", heading: HeadingLevel.HEADING_1 }),
            ...(tindakList.length
              ? tindakList.map((t) => new Paragraph({ text: `• ${t}` }))
              : [new Paragraph({ text: "-" })]),
            ...(notulen.actionItems.length
              ? [
                  new Paragraph({ text: "Daftar Aksi", heading: HeadingLevel.HEADING_1 }),
                  new Table({
                    width: { size: 100, type: WidthType.PERCENTAGE },
                    rows: [
                      new TableRow({
                        children: [
                          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "No", bold: true })] })] }),
                          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Deskripsi", bold: true })] })] }),
                          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "PIC", bold: true })] })] }),
                          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Tenggat", bold: true })] })] }),
                        ],
                      }),
                      ...notulen.actionItems.map((it, idx) => new TableRow({
                        children: [
                          new TableCell({ children: [new Paragraph({ text: String(idx + 1) })] }),
                          new TableCell({ children: [new Paragraph({ text: it.deskripsi || "-" })] }),
                          new TableCell({ children: [new Paragraph({ text: it.pic || "-" })] }),
                          new TableCell({ children: [new Paragraph({ text: it.due || "-" })] }),
                        ],
                      })),
                    ],
                  }),
                ]
              : []),
          ],
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title}.docx`;
    a.click();
    URL.revokeObjectURL(url);
    Swal.fire({ toast: true, position: "top-end", icon: "success", title: "File .docx dibuat", timer: 1500, showConfirmButton: false });
  };

  const downloadPdf = () => {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 40;
    let y = margin;
    const addText = (txt: string, size = 12, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(txt, 515);
      doc.text(lines, margin, y);
      y += lines.length * (size + 2);
    };
    addText(notulen.judul || "Notulen Rapat", 18, true);
    y += 8;
    addText(`Tanggal: ${notulen.tanggal || "-"}    Waktu: ${notulen.waktu || "-"}`);
    addText(`Lokasi: ${notulen.lokasi || "-"}`);
    addText(`Pemimpin: ${notulen.pemimpin || "-"}`);
    y += 6;
    addText("Peserta", 14, true);
    addText((notulen.peserta || "-").split(",").map((s) => s.trim()).filter(Boolean).join(", ") || "-");
    addText("Agenda", 14, true);
    addText(notulen.agenda || "-");
    addText("Ringkasan", 14, true);
    addText(notulen.ringkasan || "-");
    addText("Keputusan", 14, true);
    addText((notulen.keputusan || "-").split(/\n|\r/).map((s) => `• ${s}`).join("\n") || "-");
    addText("Tindak Lanjut", 14, true);
    addText((notulen.tindakLanjut || "-").split(/\n|\r/).map((s) => `• ${s}`).join("\n") || "-");
    if (notulen.actionItems.length) {
      addText("Daftar Aksi", 14, true);
      notulen.actionItems.forEach((it, i) => {
        addText(`${i + 1}. ${it.deskripsi} | PIC: ${it.pic || "-"} | Tenggat: ${it.due || "-"}`);
      });
    }
    doc.save(`${notulen.judul || "Notulen Rapat"}.pdf`);
    Swal.fire({ toast: true, position: "top-end", icon: "success", title: "File PDF dibuat", timer: 1500, showConfirmButton: false });
  };

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") {
        Swal.fire({ icon: "error", title: "Browser tidak mendukung", text: "Gunakan Chrome/Edge terbaru" });
        return;
      }
      const isSecure = window.isSecureContext || location.hostname === "localhost";
      if (!isSecure) {
        Swal.fire({ icon: "error", title: "Butuh HTTPS/localhost", text: "Buka di http://localhost:3000 atau gunakan HTTPS" });
        return;
      }
      try {
        const perm = await (navigator.permissions as unknown as { query: (q: { name: "microphone" }) => Promise<{ state: "granted" | "denied" | "prompt" }> }).query({ name: "microphone" });
        if (perm && perm.state === "denied") {
          Swal.fire({ icon: "error", title: "Akses mikrofon ditolak", text: "Periksa Site settings dan Windows Privacy" });
          return;
        }
      } catch {}
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const type = (MediaRecorder as unknown as { isTypeSupported?: (t: string) => boolean }).isTypeSupported?.("audio/webm")
        ? "audio/webm"
        : (MediaRecorder as unknown as { isTypeSupported?: (t: string) => boolean }).isTypeSupported?.("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : (MediaRecorder as unknown as { isTypeSupported?: (t: string) => boolean }).isTypeSupported?.("audio/mp4")
        ? "audio/mp4"
        : "";
      const m = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
      const local: Blob[] = [];
      m.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) local.push(e.data);
      };
      m.onstop = async () => {
        setRecording(false);
        setRec(null);
        const blob = new Blob(local, { type: type || "audio/webm" });
        setChunks([]);
        await transcribeAudio(blob);
      };
      m.start(5000);
      setRec(m);
      setChunks([]);
      setRecording(true);
      setElapsed(0);
      const startAt = Date.now();
      const tick = setInterval(() => {
        const sec = Math.floor((Date.now() - startAt) / 1000);
        setElapsed(sec);
        if (sec >= 3600 && m.state === "recording") m.stop();
      }, 1000);
      setTimeout(() => clearInterval(tick), 3605000);
      Swal.fire({ toast: true, position: "top-end", icon: "info", title: "Rekaman dimulai", timer: 1200, showConfirmButton: false });
    } catch {
      Swal.fire({ icon: "error", title: "Gagal", text: "Tidak dapat mengakses mikrofon" });
    }
  };

  const stopRecording = () => {
    if (rec && rec.state === "recording") {
      rec.stop();
      Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Rekaman dihentikan", timer: 1200, showConfirmButton: false });
    }
  };

  const transcribeAudio = async (blob: Blob) => {
    try {
      const fd = new FormData();
      fd.append("file", blob, "audio.webm");
      const res = await fetch("/api/transcribe", { method: "POST", body: fd });
      const data = (await res.json()) as { transcript?: string; result?: AiResult; error?: string };
      if (!res.ok || !data.result) {
        throw new Error(data.error || "Gagal transkripsi");
      }
      setAiResult(data.result);
      setNotulen((p) => ({ ...p, ringkasan: data.result.improvedText }));
      Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Transkripsi dan koreksi selesai", timer: 1500, showConfirmButton: false });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Kesalahan";
      Swal.fire({ icon: "error", title: "Gagal", text: msg });
    }
  };

  const resetForm = async () => {
    const res = await Swal.fire({ title: "Reset form?", text: "Semua data akan dihapus", icon: "warning", showCancelButton: true, confirmButtonText: "Ya, reset" });
    if (res.isConfirmed) {
      setNotulen({
        judul: "",
        tanggal: "",
        waktu: "",
        lokasi: "",
        pemimpin: "",
        peserta: "",
        agenda: "",
        ringkasan: "",
        keputusan: "",
        tindakLanjut: "",
        actionItems: [],
      });
      setAiResult(null);
      Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Form direset", timer: 1200, showConfirmButton: false });
    }
  };

  const storageKey = "notulen-draft-v1";
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Notulen;
        setNotulen(parsed);
      }
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(notulen));
    } catch {}
  }, [notulen]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-7xl p-6">
        <header className="mb-6 rounded-xl border bg-white/60 px-5 py-4 shadow-sm dark:bg-black/40">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-semibold">Notulen Rapat AI</h1>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Susun notulen yang jelas, rapi, dan mudah dibagikan.</p>
            </div>
            <div className="flex gap-2">
              <select
                className="rounded-md border px-3 py-2 text-sm"
                defaultValue=""
                onChange={(e) => e.target.value && applyTemplate(e.target.value)}
              >
                <option value="">Template cepat</option>
                <option value="koordinasi">Koordinasi</option>
                <option value="evaluasi">Evaluasi</option>
              </select>
              <button onClick={resetForm} className="rounded-md border px-3 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/10">Reset</button>
            </div>
          </div>
        </header>

        {info && <div className="mt-3 rounded-md bg-green-100 px-3 py-2 text-sm text-green-900">{info}</div>}
        {error && <div className="mt-3 rounded-md bg-red-100 px-3 py-2 text-sm text-red-900">{error}</div>}

        <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="rounded-xl border bg-white/60 p-4 shadow-sm dark:bg-black/40 animate-slide-up">
              <h2 className="mb-3 text-lg font-semibold">Detail Rapat</h2>
              <div className="space-y-2">
                <label className="text-sm font-medium">Judul</label>
                <input
                  className={`w-full rounded-md border p-2 ${hasError("judul") ? "border-red-500" : ""}`}
                  value={notulen.judul}
                  onChange={updateField("judul")}
                  placeholder="Contoh: Rapat Koordinasi Proyek X"
                />
                {hasError("judul") && <div className="text-xs text-red-600">Wajib diisi</div>}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Tanggal</label>
                  <input
                    type="date"
                    className={`w-full rounded-md border p-2 ${hasError("tanggal") ? "border-red-500" : ""}`}
                    value={notulen.tanggal}
                    onChange={updateField("tanggal")}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Waktu</label>
                  <input
                    type="time"
                    className={`w-full rounded-md border p-2 ${hasError("waktu") ? "border-red-500" : ""}`}
                    value={notulen.waktu}
                    onChange={updateField("waktu")}
                  />
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Lokasi</label>
                  <input
                    className="w-full rounded-md border p-2"
                    value={notulen.lokasi}
                    onChange={updateField("lokasi")}
                    placeholder="Online/Offline, Ruang Rapat A"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Pemimpin Rapat</label>
                  <input
                    className="w-full rounded-md border p-2"
                    value={notulen.pemimpin}
                    onChange={updateField("pemimpin")}
                    placeholder="Nama pemimpin"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border bg-white/60 p-4 shadow-sm dark:bg-black/40 animate-slide-up">
              <h2 className="mb-3 text-lg font-semibold">Isi Rapat</h2>
              <div className="space-y-2">
                <label className="text-sm font-medium">Peserta</label>
                <textarea
                  className="min-h-24 w-full rounded-md border p-2"
                  value={notulen.peserta}
                  onChange={updateField("peserta")}
                  placeholder="Daftar peserta, pisahkan dengan koma"
                />
              </div>
              <div className="mt-3 space-y-2">
                <label className="text-sm font-medium">Agenda</label>
                <textarea
                  className="min-h-24 w-full rounded-md border p-2"
                  value={notulen.agenda}
                  onChange={updateField("agenda")}
                  placeholder="Agenda pembahasan"
                />
              </div>
              <div className="mt-3 space-y-2">
                <label className="text-sm font-medium">Ringkasan</label>
                <textarea
                  className={`min-h-32 w-full rounded-md border p-2 ${hasError("ringkasan") ? "border-red-500" : ""}`}
                  value={notulen.ringkasan}
                  onChange={updateField("ringkasan")}
                  placeholder="Ringkas jalannya rapat"
                />
                <div className="text-right text-xs text-zinc-500">{notulen.ringkasan.length} karakter</div>
              </div>
              <div className="mt-3 space-y-2">
                <label className="text-sm font-medium">Keputusan</label>
                <textarea
                  className="min-h-24 w-full rounded-md border p-2"
                  value={notulen.keputusan}
                  onChange={updateField("keputusan")}
                  placeholder="Keputusan rapat (poin-poin)"
                />
                <div className="text-right text-xs text-zinc-500">{notulen.keputusan.length} karakter</div>
              </div>
              <div className="mt-3 space-y-2">
                <label className="text-sm font-medium">Tindak Lanjut</label>
                <textarea
                  className="min-h-24 w-full rounded-md border p-2"
                  value={notulen.tindakLanjut}
                  onChange={updateField("tindakLanjut")}
                  placeholder="Daftar aksi, PIC, dan tenggat"
                />
                <div className="text-right text-xs text-zinc-500">{notulen.tindakLanjut.length} karakter</div>
              </div>
            </div>

            <div className="rounded-xl border bg-white/60 p-4 shadow-sm dark:bg-black/40 animate-slide-up">
              <h2 className="mb-3 text-lg font-semibold">Daftar Aksi</h2>
              <div className="space-y-3">
                {notulen.actionItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <input
                      className="col-span-6 rounded-md border p-2"
                      placeholder="Deskripsi tugas"
                      value={it.deskripsi}
                      onChange={(e) => {
                        const v = e.target.value;
                        setNotulen((p) => {
                          const list = [...p.actionItems];
                          list[idx] = { ...list[idx], deskripsi: v };
                          return { ...p, actionItems: list };
                        });
                      }}
                    />
                    <input
                      className="col-span-3 rounded-md border p-2"
                      placeholder="PIC"
                      value={it.pic}
                      onChange={(e) => {
                        const v = e.target.value;
                        setNotulen((p) => {
                          const list = [...p.actionItems];
                          list[idx] = { ...list[idx], pic: v };
                          return { ...p, actionItems: list };
                        });
                      }}
                    />
                    <input
                      type="date"
                      className="col-span-2 rounded-md border p-2"
                      placeholder="Tenggat"
                      value={it.due}
                      onChange={(e) => {
                        const v = e.target.value;
                        setNotulen((p) => {
                          const list = [...p.actionItems];
                          list[idx] = { ...list[idx], due: v };
                          return { ...p, actionItems: list };
                        });
                      }}
                    />
                    <button
                      onClick={() => setNotulen((p) => ({ ...p, actionItems: p.actionItems.filter((_, i) => i !== idx) }))}
                      className="col-span-1 rounded-md border px-3 py-2 hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => setNotulen((p) => ({ ...p, actionItems: [...p.actionItems, { deskripsi: "", pic: "", due: "" }] }))}
                  className="rounded-md border px-4 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/10"
                >
                  Tambah Item
                </button>
              </div>
            </div>
            <div className="rounded-xl border bg-white/60 p-4 shadow-sm dark:bg-black/40 animate-slide-up">
              <h2 className="mb-3 text-lg font-semibold">Perekaman Audio</h2>
              <div className="flex items-center gap-3">
                <button onClick={startRecording} disabled={recording} className="rounded-md bg-foreground px-4 py-2 text-background disabled:opacity-50 hover:opacity-90">Mulai Rekam</button>
                <button onClick={stopRecording} disabled={!recording} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Stop</button>
                <span className="text-sm">Durasi: {String(Math.floor(elapsed/60)).padStart(2,"0")}:{String(elapsed%60).padStart(2,"0")} (maks 1 jam)</span>
              </div>
              <div className="mt-3">
                <input type="file" accept="audio/*" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) await transcribeAudio(f);
                }} />
              </div>
            </div>
          </div>
          <div className="lg:sticky lg:top-6">
            <div className="rounded-xl border bg-white/60 p-4 shadow-sm dark:bg-black/40 animate-slide-up">
              <h2 className="mb-2 text-lg font-semibold">Preview Notulen</h2>
              <div className="whitespace-pre-wrap rounded-md border p-4 text-sm">
                {toPretty(notulen)}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={copyToClipboard} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Salin</button>
                <button onClick={downloadTxt} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Unduh .txt</button>
                <button onClick={downloadDocx} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Unduh .docx</button>
                <button onClick={downloadPdf} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Unduh PDF</button>
                <button onClick={() => window.print()} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Cetak</button>
              </div>
            </div>
            {aiResult && (
              <div className="mt-6 rounded-xl border bg-white/60 p-4 shadow-sm dark:bg-black/40 animate-slide-up">
                <h2 className="mb-2 text-lg font-semibold">Versi Diperbaiki</h2>
                <div className="whitespace-pre-wrap rounded-md border p-3 text-sm">{aiResult.improvedText}</div>
                <h3 className="mt-3 text-sm font-medium">Saran Peningkatan</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {aiResult.tips?.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            onClick={submitAi}
            disabled={loading}
            className="rounded-md bg-foreground px-4 py-2 text-background hover:opacity-90 disabled:opacity-50"
          >
            {loading ? <span className="spinner" /> : "Perbaiki dengan AI"}
          </button>
          <button onClick={copyToClipboard} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Salin</button>
          <button onClick={downloadTxt} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Unduh .txt</button>
          <button onClick={downloadDocx} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Unduh .docx</button>
          <button onClick={downloadPdf} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Unduh PDF</button>
          <button onClick={() => window.print()} className="rounded-md border px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">Cetak</button>
        </div>

        
      </main>
    </div>
  );
}
