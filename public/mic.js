// mic.js — robust press-and-hold microphone

let micState = 'idle';
let mediaStream = null;
let recorder = null;
let chunks = [];

function mime() {
  return MediaRecorder.isTypeSupported('audio/mp4;codecs=aac') ? 'audio/mp4' : 'audio/webm';
}

async function startRecording() {
  try {
    window.dispatchEvent(new CustomEvent('trace', { detail: { phase: 'MIC_START' } }));
    micState = 'recording';
    
    // Update UI to show recording state
    const micBtn = document.getElementById('micBtn');
    const timer = document.getElementById('timer');
    if (micBtn) micBtn.classList.add('recording');
    if (timer) {
      timer.style.display = 'flex';
      timer.textContent = '00';
    }
    
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: { 
        echoCancellation: true, 
        noiseSuppression: true, 
        autoGainControl: true, 
        channelCount: 1, 
        sampleRate: 44100 
      }
    });
    recorder = new MediaRecorder(mediaStream, { mimeType: mime() });
    chunks = [];
    recorder.ondataavailable = e => { 
      if (e.data.size) chunks.push(e.data); 
    };
    recorder.onstop = async () => {
      const blob = new Blob(chunks, { type: recorder?.mimeType });
      cleanup();
      window.dispatchEvent(new CustomEvent('trace', { 
        detail: { phase: 'MIC_STOP', size: blob.size } 
      }));
      await sendAudioToWhisper(blob);
    };
    recorder.start();
    
    // Start timer
    let seconds = 0;
    const timerInterval = setInterval(() => {
      seconds++;
      if (timer) {
        timer.textContent = seconds.toString().padStart(2, '0');
      }
      if (micState !== 'recording') {
        clearInterval(timerInterval);
      }
    }, 1000);
    
  } catch (err) {
    micState = 'error';
    window.dispatchEvent(new CustomEvent('trace', { 
      detail: { phase: 'MIC_ERROR', error: err?.name || String(err) } 
    }));
    alert(humanMicError(err));
    cleanup();
  }
}

function stopRecording() {
  if (!recorder || micState !== 'recording') return;
  micState = 'stopping';
  
  // Update UI to hide recording state
  const micBtn = document.getElementById('micBtn');
  const timer = document.getElementById('timer');
  if (micBtn) micBtn.classList.remove('recording');
  if (timer) timer.style.display = 'none';
  
  recorder.stop();
}

function cleanup() {
  recorder?.stream.getTracks().forEach(t => t.stop());
  recorder = null; 
  mediaStream = null; 
  micState = 'idle';
  
  // Ensure UI is cleaned up
  const micBtn = document.getElementById('micBtn');
  const timer = document.getElementById('timer');
  if (micBtn) micBtn.classList.remove('recording');
  if (timer) timer.style.display = 'none';
}

function humanMicError(err) {
  if (err?.name === 'NotAllowedError') return 'Microfoontoegang geweigerd. Sta toegang toe in je browser.';
  if (err?.name === 'NotFoundError') return 'Geen microfoon gevonden.';
  return 'Opnemen mislukt. Probeer opnieuw.';
}

// Make available globally
window.startRecording = startRecording;
window.stopRecording = stopRecording;
window.micState = micState;
