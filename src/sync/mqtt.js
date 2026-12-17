/* Cliente MQTT 3.1.1 mínimo sobre WebSocket (QoS 0, mensajes retenidos). Se reconecta solo. */
const te = new TextEncoder(), td = new TextDecoder();
const str = (s) => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const remLen = (n) => { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return out; };
const packet = (type, body) => new Uint8Array([type, ...remLen(body.length), ...body]);

export class MqttLink {
  constructor(url, { clientId, onMessage, onState, keepAlive = 30 } = {}) {
    this.url = url; this.clientId = clientId || 'fdp3-' + Math.random().toString(36).slice(2, 10);
    this.onMessage = onMessage || (() => {}); this.onState = onState || (() => {});
    this.keepAlive = keepAlive; this.subs = new Set(); this.queue = [];
    this.ws = null; this.buf = new Uint8Array(0); this.ok = false; this.closed = false; this.tries = 0; this.pid = 1;
    this.state = 'off';
    this.connect();
  }
  setState(s) { if (this.state !== s) { this.state = s; this.onState(s, this); } }
  connect() {
    if (this.closed) return;
    this.setState('connecting');
    let ws;
    try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { this.retry(); return; }
    this.ws = ws; ws.binaryType = 'arraybuffer';
    const timer = setTimeout(() => { if (!this.ok) { try { ws.close(); } catch (e) { /* nada */ } } }, 9000);
    ws.onopen = () => {
      const body = [...str('MQTT'), 4, 2, this.keepAlive >> 8, this.keepAlive & 255, ...str(this.clientId)];
      this.raw(packet(0x10, body));
    };
    ws.onmessage = (ev) => {
      const b = new Uint8Array(ev.data), n = new Uint8Array(this.buf.length + b.length);
      n.set(this.buf); n.set(b, this.buf.length); this.buf = n; this.parse();
    };
    ws.onclose = () => { clearTimeout(timer); this.ok = false; clearInterval(this.ping); if (!this.closed) { this.setState('error'); this.retry(); } };
    ws.onerror = () => { /* onclose se encarga */ };
  }
  retry() {
    if (this.closed) return;
    this.tries++;
    const ms = Math.min(20000, 800 * Math.pow(1.7, Math.min(this.tries, 8))) + Math.random() * 400;
    clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), ms);
  }
  raw(p) { try { if (this.ws && this.ws.readyState === 1) { this.ws.send(p); return true; } } catch (e) { /* se reconecta */ } return false; }
  parse() {
    while (this.buf.length >= 2) {
      let mul = 1, val = 0, k = 1, byte;
      do { if (k >= this.buf.length) return; byte = this.buf[k++]; val += (byte & 127) * mul; mul *= 128; } while (byte & 128);
      if (this.buf.length < k + val) return;
      const type = this.buf[0] >> 4, flags = this.buf[0] & 15, body = this.buf.subarray(k, k + val);
      this.buf = this.buf.slice(k + val);
      if (type === 2) {                                                       // CONNACK
        if (body[1] === 0) {
          this.ok = true; this.tries = 0;
          for (const t of this.subs) this.sendSub(t);
          clearInterval(this.ping);
          this.ping = setInterval(() => this.raw(new Uint8Array([0xC0, 0])), (this.keepAlive - 5) * 1000);
          this.setState('open');
          const q = this.queue; this.queue = [];
          for (const [t, p, r] of q) this.publish(t, p, r);
        } else { this.setState('error'); try { this.ws.close(); } catch (e) { /* nada */ } }
      } else if (type === 3) {                                                // PUBLISH
        const tl = (body[0] << 8) | body[1];
        const topic = td.decode(body.subarray(2, 2 + tl));
        let off = 2 + tl;
        if ((flags >> 1) & 3) off += 2;
        let text = '';
        try { text = td.decode(body.subarray(off)); } catch (e) { continue; }
        try { this.onMessage(topic, text, !!(flags & 1)); } catch (e) { console.warn('mensaje', e); }
      }
    }
  }
  sendSub(t) { const id = (this.pid++ & 0xffff) || 1; this.raw(packet(0x82, [id >> 8, id & 255, ...str(t), 0])); }
  subscribe(topic) { this.subs.add(topic); if (this.ok) this.sendSub(topic); }
  publish(topic, payload, retain = false) {
    if (!this.ok) { this.queue.push([topic, payload, retain]); if (this.queue.length > 20) this.queue.shift(); return false; }
    const body = [...str(topic), ...te.encode(payload)];
    return this.raw(packet(0x30 | (retain ? 1 : 0), body));
  }
  close() {
    this.closed = true; clearTimeout(this.rt); clearInterval(this.ping);
    try { if (this.ws && this.ws.readyState === 1) this.ws.send(new Uint8Array([0xE0, 0])); this.ws && this.ws.close(); } catch (e) { /* nada */ }
    this.setState('off');
  }
}
