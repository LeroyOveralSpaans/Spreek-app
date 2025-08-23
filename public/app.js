/* app.js — main UI wiring (press–hold mic, single assistant bubble, TTS replay) */

const micBtn = document.getElementById("micBtn");
const timerEl = document.getElementById("timer");
const chatArea = document.getElementById("chatArea");

/* ==== helper: MIME detection for Safari/Chrome ==== */
function pickSupportedMime() {
  const MR = window.MediaRecorder;
  if (!MR) return "audio/wav";
  if (MR.isTypeSupported?.("audio/webm;codecs=opus")) return "audio/webm;codecs=opus";
  if (MR.isTypeSupported?.("audio/webm")) return "audio/webm";
  if (MR.isTypeSupported?.("audio/mp4;codecs=mp4a.40.2")) return "audio/mp4"; // Safari/iOS
  if (MR.isTypeSupported?.("audio/mp4")) return "audio/mp4";
  return "audio/wav";
}

/* ==== simple chat rendering ==== */
function appendMessage(role, text) {
  const msg = document.createElement("div");
  msg.className = `message ${role} fade-in`;

  const content = document.createElement("div");
  content.className = "message-content";
  content.textContent = text;

  if (role === "tutor") {
    const replay = document.createElement("button");
    replay.className = "replay-btn";
    replay.textContent = "▶";
    replay.style.display = "none";
    replay.addEventListener("click", () => {
      const url = replay.dataset.url;
      if (url) new Audio(url).play().catch(() => {});
    });
    content.appendChild(replay);
  }

  msg.appendChild(content);
  chatArea.appendChild(msg);
  chatArea.scrollTop = chatArea.scrollHeight;
  return msg;
}

/* ==== timer bubble above mic ==== */
let timerId, seconds = 0;
function startTimer() {
  seconds = 0;
  timerEl.style.display = "flex";
  timerEl.textContent = "00";
  timerId = setInterval(() => {
    seconds += 1;
    timerEl.textContent = String(seconds).padStart(2, "0");
  }, 1000);
}
function stopTimer() {
  clearInterval(timerId);
  timerEl.style.display = "none";
}

/* ==== media recorder state ==== */
let mediaRecorder, chunks = [], stream;

/* ==== press-and-hold mic ==== */
async function startRecording() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
        sampleRate: 48000
      }
    });
    const mime = pickSupportedMime();
    chunks = [];
    mediaRecorder = new MediaRecorder(stream, { mimeType: mime });
    mediaRecorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mediaRecorder.onerror = e => console.error("recorder error", e);
    mediaRecorder.start(100);

    micBtn.classList.add("recording");
    startTimer();
  } catch (err) {
    alert("Microfoonfout: " + (err?.message || err));
  }
}

async function stopRecording() {
  try { mediaRecorder?.stop(); } catch {}
  stopTimer();
  micBtn.classList.remove("recording");

  // Release the mic so subsequent starts succeed (prevents stuck red icon)
  if (stream) stream.getTracks().forEach(t => t.stop());

  await new Promise(r => setTimeout(r, 120)); // allow last chunk flush

  if (!chunks.length) {
    alert("Geen audio vastgelegd. Probeer opnieuw.");
    return;
  }

  const mime = pickSupportedMime();
  const ext = mime.includes("mp4") ? "m4a" : mime.includes("webm") ? "webm" : "wav";
  const blob = new Blob(chunks, { type: mime });
  const file = new File([blob], `recording.${ext}`);

  try {
    const text = await transcribeWhisper(file);
    if (text && text.trim()) {
      await handleUserTurn(text.trim());
    } else {
      alert("Transcript leeg. Probeer opnieuw.");
    }
  } catch (e) {
    console.error(e);
    alert("Transcribe fout: " + (e?.message || e));
  }
}

/* attach both mouse and touch for press & hold */
micBtn.addEventListener("mousedown", startRecording);
micBtn.addEventListener("mouseup", stopRecording);
micBtn.addEventListener("touchstart", (e) => { e.preventDefault(); startRecording(); }, { passive: false });
micBtn.addEventListener("touchend",   (e) => { e.preventDefault(); stopRecording(); },   { passive: false });

/* ==== single-turn flow: user → GPT-4.1 → TTS on same bubble ==== */
async function handleUserTurn(userText) {
  // 1) user bubble
  appendMessage("student", userText);

  // 2) assistant text (single source of truth)
  const assistantText = await askGPT41(userText);

  // 3) create ONE assistant bubble
  const assistantNode = appendMessage("tutor", assistantText);

  // 4) TTS → enhance same node with replay URL (do NOT append another message)
  try {
    const { url } = await synthesizeTTS(assistantText, { voice: "nova", format: "mp3", language: "es-ES" });
    const replayBtn = assistantNode.querySelector(".replay-btn");
    if (replayBtn) {
      replayBtn.dataset.url = url;
      replayBtn.style.display = "inline-block";
    }
    // Autoplay (a user gesture already occurred via press & hold)
    new Audio(url).play().catch(() => {});
  } catch (e) {
    console.warn("TTS failed", e);
  }
}

