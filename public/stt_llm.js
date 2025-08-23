// stt_llm.js — glue: STT → add user msg → LLM → add/update assistant → TTS once

// These will be available globally from other modules

async function sendAudioToWhisper(blob) {
  try {
    window.dispatchEvent(new CustomEvent('trace', { detail: { phase: 'STT_REQUEST' } }));
    const fd = new FormData(); 
    fd.append('audio', blob, blob.type === 'audio/mp4' ? 'audio.m4a' : 'audio.webm');
    const stt = await fetch('/api/transcribe', { method: 'POST', body: fd });
    const tr = await stt.json();
    const userText = (tr.text || '').trim();
    window.dispatchEvent(new CustomEvent('trace', { 
      detail: { phase: 'STT_RESPONSE', text: userText } 
    }));
    if (!userText) return;
    window.addMessage({ role: 'user', content: userText });

    window.dispatchEvent(new CustomEvent('trace', { detail: { phase: 'LLM_REQUEST' } }));
    const r = await fetch('/api/chat', { 
      method: 'POST', 
      headers: { 'Content-Type': 'application/json' }, 
      body: JSON.stringify({ text: userText }) 
    });
    const data = await r.json();
    const assistant = (data.reply || '').trim();
    window.dispatchEvent(new CustomEvent('trace', { 
      detail: { phase: 'LLM_RESPONSE', text: assistant } 
    }));

    window.addMessage({ role: 'assistant', content: assistant }); // one bubble
    if (window.canAutoplay()) window.speak(assistant);
  } catch (e) {
    window.dispatchEvent(new CustomEvent('trace', { 
      detail: { phase: 'PIPELINE_ERROR', error: String(e) } 
    }));
    alert('Fout in de spreekflow. Controleer internet/HTTPS en probeer opnieuw.');
  }
}

// Make available globally
window.sendAudioToWhisper = sendAudioToWhisper;
