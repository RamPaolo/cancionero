// Servidor MQTT de prueba (por WebSocket) para probar «En vivo» sin internet: node test/broker.mjs [puerto]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const aedesMod = require('aedes');
const createBroker = aedesMod.createBroker || aedesMod.default || aedesMod;
const { WebSocketServer, createWebSocketStream } = require('ws');
const http = require('http');
const port = +(process.argv[2] || 18831);
const broker = typeof createBroker === 'function' && createBroker.length === 0 && aedesMod.createBroker ? await aedesMod.createBroker() : createBroker();
const srv = http.createServer();
const wss = new WebSocketServer({ server: srv, handleProtocols: (protocols) => (protocols.has('mqtt') ? 'mqtt' : false) });
wss.on('connection', (ws) => { const stream = createWebSocketStream(ws); broker.handle(stream); });
srv.listen(port, () => console.log('broker ws://localhost:' + port));
