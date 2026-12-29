// WebSocket bağlantısı ve olay dağıtımı.
const on = {};
let ws, retry = 0;
export const net = {
  rtt: 0, open: false,
  on(t, f) { on[t] = f; },
  send(m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); },
  connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { retry = 0; net.open = true; on.open?.(); };
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'pong') net.rtt = net.rtt ? net.rtt * 0.7 + (performance.now() - m.c) * 0.3 : performance.now() - m.c; else on[m.t]?.(m); };
    ws.onclose = () => {
      if (net.open || !retry) on.close?.();
      net.open = false;
      setTimeout(net.connect, Math.min(8000, 800 * 2 ** retry++));
    };
  },
};
setInterval(() => net.send({ t: 'ping', c: performance.now(), rtt: net.rtt }), 2000);
