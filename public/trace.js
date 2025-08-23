// trace.js — bug checker overlay with live phases + timestamps

const rows = [];

function now() { 
  return new Date().toISOString().split('T')[1].replace('Z', ''); 
}

function render() {
  let el = document.getElementById('trace-panel');
  if (!el) {
    el = document.createElement('div'); 
    el.id = 'trace-panel';
    Object.assign(el.style, {
      position: 'fixed', 
      right: '8px', 
      bottom: '8px', 
      width: '320px', 
      maxHeight: '40vh',
      overflow: 'auto', 
      background: 'rgba(0,0,0,0.8)', 
      color: '#fff', 
      font: '12px/1.4 system-ui, -apple-system, sans-serif',
      padding: '8px 10px', 
      borderRadius: '10px', 
      zIndex: '999999'
    });
    document.body.appendChild(el);
  }
  el.innerHTML = `<div style="font-weight:700;margin-bottom:6px">Trace</div>` +
    rows.slice(-20).map(r => 
      `<div>[${r.t}] <b>${r.phase}</b> ${r.info ? JSON.stringify(r.info).slice(0,140) : ''}</div>`
    ).join('');
}

function installTrace() {
  window.addEventListener('trace', (e) => {
    rows.push({ 
      t: now(), 
      phase: e.detail?.phase || 'UNKNOWN', 
      info: e.detail 
    });
    console.log('[TRACE]', e.detail?.phase, e.detail);
    render();
  });
  window.addEventListener('error', (e) => {
    rows.push({ 
      t: now(), 
      phase: 'WINDOW_ERROR', 
      info: e?.message 
    });
    render();
  });
  window.addEventListener('unhandledrejection', (e) => {
    rows.push({ 
      t: now(), 
      phase: 'PROMISE_REJECTION', 
      info: String(e.reason) 
    });
    render();
  });
}

// Make available globally
window.installTrace = installTrace;
