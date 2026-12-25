// Runs JavaScript in the app's WebView through the debugging port: node cdp.mjs '<expression>'
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('http')) || list[0];
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
const res = await new Promise((r) => { ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) r(m); }; ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], awaitPromise: true, returnByValue: true, userGesture: true } })); });
console.log(res.result?.exceptionDetails ? 'JS ERROR ' + JSON.stringify(res.result.exceptionDetails).slice(0, 400) : typeof res.result.result.value === 'string' ? res.result.result.value : JSON.stringify(res.result.result.value));
ws.close();
