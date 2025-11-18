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

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof Blob)) {
      return Response.json({ error: "File audio tidak ditemukan" }, { status: 400 });
    }
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return Response.json({ error: "OPENAI_API_KEY belum diset" }, { status: 500 });
    }

    const up = new FormData();
    up.append("file", file, "audio.webm");
    up.append("model", "whisper-1");
    up.append("language", "id");

    const tr = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: up,
    });
    if (!tr.ok) {
      const txt = await tr.text();
      return Response.json({ error: `Gagal transkripsi: ${txt}` }, { status: 500 });
    }
    const tJson = await tr.json();
    const transcript: string = tJson?.text || "";

    const prompt = `Anda adalah editor bahasa Indonesia. Rapikan transkrip pembicaraan agar baku, jelas, dan ringkas. Kembalikan JSON: {"improvedText": string, "tips": string[]} dan jika mungkin tambahkan "structure" notulen.`;
    const chat = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: transcript },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!chat.ok) {
      const txt = await chat.text();
      return Response.json({ transcript, error: `Gagal koreksi: ${txt}` }, { status: 500 });
    }
    const cJson = await chat.json();
    const content = cJson?.choices?.[0]?.message?.content;
    let result: AiResult | null = null;
    try {
      result = content ? JSON.parse(content) : null;
    } catch {
      result = null;
    }
    if (!result) {
      return Response.json({ transcript, result: { improvedText: transcript, tips: ["Tidak dapat mem-parsing hasil AI."] } }, { status: 200 });
    }
    return Response.json({ transcript, result }, { status: 200 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Kesalahan server";
    return Response.json({ error: msg }, { status: 500 });
  }
}