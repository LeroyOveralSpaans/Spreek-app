// tts.js — speak only, no UI writes

async function speak(text) {
  if (!text?.trim()) return;
  try {
    const r = await fetch('/api/tts', {
      method: 'POST', 
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    if (!r.ok) throw new Error('TTS HTTP ' + r.status);
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    await audio.play();
  } catch (e) {
    window.dispatchEvent(new CustomEvent('trace', { 
      detail: { phase: 'TTS_ERROR', error: String(e) } 
    }));
    alert('Audio afspelen geblokkeerd of TTS mislukt. Tik eerst op het scherm en probeer opnieuw.');
  }
}

// Make available globally
window.speak = speak;
