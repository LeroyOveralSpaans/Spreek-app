/* chat.js — GPT-4.1 chat */
const OPENAI_API_KEY = window.OPENAI_API_KEY || "<PUT_KEY_HERE>";

async function askGPT41(userText) {
  const body = {
    model: "gpt-4.1",
    temperature: 0.6,
    messages: [
      { role: "system", content: "Habla solo español de España (es-ES). Sé natural y breve. Corrige errores claros sin metalenguaje. Máx. 40 palabras." },
      { role: "user", content: userText }
    ]
  };

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    throw new Error("Chat failed: " + (await res.text()));
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content || "";
}
