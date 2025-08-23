/* transcribe.js — Whisper transcription */
const OPENAI_API_KEY = window.OPENAI_API_KEY || "<PUT_KEY_HERE>";

async function transcribeWhisper(file) {
  const form = new FormData();
  form.append("file", file);
  form.append("model", "whisper-1");     // or "gpt-4o-transcribe" if you prefer
  form.append("language", "es");

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: form
  });
  if (!res.ok) {
    throw new Error("Whisper failed: " + (await res.text()));
  }
  const data = await res.json();
  return data?.text || "";
}
