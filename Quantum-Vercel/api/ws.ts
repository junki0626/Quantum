import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import { WebSocketServer, WebSocket } from "ws";

const server = createServer();
const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 });
const INSTANCE_ID = randomUUID();
const redisUrl = process.env.REDIS_URL;
const publisher = redisUrl ? new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true }) : null;

wss.on("connection", async (socket: WebSocket, request) => {
  const url = new URL(request.url || "/", "http://localhost");
  const room = (url.searchParams.get("room") || "").replace(/\D/g, "").slice(0, 6);
  if (!/^\d{6}$/.test(room)) {
    socket.close(1008, "Invalid room code");
    return;
  }
  if (!redisUrl || !publisher) {
    socket.close(1011, "Redis is not configured");
    return;
  }

  const channel = `quantum:room:${room}`;
  const subscriber = new Redis(redisUrl, { maxRetriesPerRequest: 2 });
  try {
    await subscriber.subscribe(channel);
    await publisher.connect().catch(() => undefined);
  } catch {
    socket.close(1011, "Redis connection failed");
    subscriber.disconnect();
    return;
  }

  const sendToSocket = (payload: string) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(payload);
  };

  subscriber.on("message", (receivedChannel, raw) => {
    if (receivedChannel !== channel) return;
    try {
      const packet = JSON.parse(raw) as { origin: string; data: unknown };
      if (packet.origin !== INSTANCE_ID) sendToSocket(JSON.stringify(packet.data));
    } catch { /* Ignore malformed Redis messages. */ }
  });

  socket.on("message", async (buffer) => {
    const raw = buffer.toString();
    if (raw.length > 24 * 1024) return;
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return; }

    // Fast local delivery to sockets attached to this same Function instance.
    for (const client of wss.clients) {
      const meta = (client as WebSocket & { quantumRoom?: string }).quantumRoom;
      if (meta === room && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(data));
      }
    }

    // Relay to sockets on other Vercel Function instances through Redis.
    try {
      await publisher.publish(channel, JSON.stringify({ origin: INSTANCE_ID, data }));
    } catch {
      sendToSocket(JSON.stringify({ type: "server-error", message: "Relay failed" }));
    }
  });

  (socket as WebSocket & { quantumRoom?: string }).quantumRoom = room;
  socket.on("close", () => subscriber.disconnect());
  socket.on("error", () => subscriber.disconnect());
});

server.on("upgrade", (request, socket, head) => {
  const pathname = new URL(request.url || "/", "http://localhost").pathname;
  if (pathname !== "/api/ws") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, (ws) => wss.emit("connection", ws, request));
});

export default server;
