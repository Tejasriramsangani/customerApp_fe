const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function connect(port) {
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json());
  const socket = new WebSocket(pages.find(p => p.type === 'page' && !p.url.startsWith('devtools:')).webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let id = 0;
  const pending = new Map(), listeners = new Map();
  socket.addEventListener('close', () => {for(const promise of pending.values()) promise.reject(new Error('Debug target disconnected'));pending.clear();});
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    if(socket.readyState!==WebSocket.OPEN){reject(new Error('Debug socket is closed'));return;}
    const timer=setTimeout(()=>reject(new Error('Debug request timed out: '+method)),15000);
    pending.set(++id, { resolve: value=>{clearTimeout(timer);resolve(value)}, reject: error=>{clearTimeout(timer);reject(error)} }); socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data);
    if (data.id) {
      const promise = pending.get(data.id); pending.delete(data.id);
      if (data.error) promise.reject(data.error); else promise.resolve(data.result);
    } else for (const listener of listeners.get(data.method) || []) listener(data.params);
  });
  const evaluate = async expression => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const wait = async expression => {
    for (let i = 0; i < 60; i++) { try { if (await evaluate(expression)) return; } catch {} await pause(500); }
    throw new Error('Timed out: ' + expression);
  };
  return { call, evaluate, wait, close: () => socket.close(), on: (name, handler) => listeners.set(name, [...(listeners.get(name) || []), handler]) };
}
module.exports = { connect, pause };
