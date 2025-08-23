// audio.js — audio context unlock for autoplay

let audioCtx = null;
let unlocked = false;

async function unlockAudio() {
  if (unlocked) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  await audioCtx.resume();
  const b = audioCtx.createBuffer(1, audioCtx.sampleRate / 100, audioCtx.sampleRate);
  const s = audioCtx.createBufferSource(); 
  s.buffer = b; 
  s.connect(audioCtx.destination); 
  s.start(0);
  unlocked = true;
}

function canAutoplay() { 
  return unlocked; 
}

// Make available globally
window.unlockAudio = unlockAudio;
window.canAutoplay = canAutoplay;
