import { NextRequest } from "next/server";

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
};

type AiResult = {
  improvedText: string;
  structure?: Partial<Notulen> & { actionItems?: string[] };
  tips?: string[];
};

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
  ].join("\n");
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const n: Notulen | undefined = body?.notulen;
    if (!n) {
      return Response.json({ error: "Payload tidak valid" }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      const improved = toPretty(n);
      const tips = [
        "Gunakan poin-poin untuk keputusan dan tindak lanjut.",
        "Cantumkan PIC dan tenggat waktu yang jelas.",
        "Pastikan ringkasan fokus pada hasil, bukan proses.",
      ];
      const result: AiResult = { improvedText: improved, tips };
      return Response.json({ result }, { status: 200 });
    }

    const prompt = `Anda adalah asisten yang mengoreksi notulen rapat berbahasa Indonesia.\n` +
      `Perbaiki kejelasan, tata bahasa, dan kerapian. Kembalikan JSON dengan format:\n` +
      `{"improvedText": string, "structure": {"judul"?: string, "tanggal"?: string, "waktu"?: string, "lokasi"?: string, "pemimpin"?: string, "peserta"?: string, "agenda"?: string, "ringkasan"?: string, "keputusan"?: string, "tindakLanjut"?: string, "actionItems"?: string[] }, "tips": string[]}\n` +
      `Pastikan "improvedText" merupakan versi rapi dan mudah dibaca. Isi "structure" jika Anda dapat mengekstraksi bagian-bagian notulen.\n` +
      `Jika informasi kurang, jangan mengada-ada; berikan tips yang relevan.`;

    const userText = toPretty(n);

    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: userText },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!resp.ok) {
      const txt = await resp.text();
      return Response.json({ error: `Gagal memanggil AI: ${txt}` }, { status: 500 });
    }

    const json = await resp.json();
    const content = json?.choices?.[0]?.message?.content;
    let result: AiResult | null = null;
    try {
      result = content ? JSON.parse(content) : null;
    } catch {
      result = null;
    }
    if (!result) {
      const fallback: AiResult = { improvedText: userText, tips: ["Tidak dapat mem-parsing hasil AI. Gunakan versi rapi."] };
      return Response.json({ result: fallback }, { status: 200 });
    }
    return Response.json({ result }, { status: 200 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Kesalahan server";
    return Response.json({ error: msg }, { status: 500 });
  }
}