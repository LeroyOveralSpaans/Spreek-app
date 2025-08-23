/* tts.js — gpt-4o-mini-tts helper */
const OPENAI_API_KEY = window.OPENAI_API_KEY || "<PUT_KEY_HERE>";

async function synthesizeTTS(text, { voice = "nova", format = "mp3", language = "es-ES" } = {}) {
  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      input: text,
      voice,
      format,
      language
    })
  });
  if (!res.ok) {
    throw new Error("TTS failed: " + (await res.text()));
  }
  const arrayBuffer = await res.arrayBuffer();
  const blob = new Blob([arrayBuffer], { type: `audio/${format}` });
  const url = URL.createObjectURL(blob);
  return { url, blob };
}
