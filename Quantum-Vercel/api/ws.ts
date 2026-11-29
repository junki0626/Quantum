import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import { WebSocketServer, WebSocket } from "ws";

// Vercel serves this HTTP server as the /api/ws Function.
const server = createServer();
const wss = new WebSocketServer({ server, maxPayload: 32 * 1024 });
const INSTANCE_ID = randomUUID();

type RoomSocket = WebSocket & { quantumRoom?: string };
type RelayPacket = { origin: string; data: unknown };

const redisUrl = process.env.REDIS_URL;
const publisher = redisUrl
  ? new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true })
  : null;

wss.on("connection", (socket: RoomSocket, request) => {
  const url = new URL(request.url || "/", "http://localhost");
  const room = (url.searchParams.get("room") || "").replace(/\D/g, "").slice(0, 6);

  if (!/^\d{6}$/.test(room)) {
    socket.close(1008, "Invalid room code");
    return;
  }

  // Register immediately. Local room play works even when Redis is not configured.
  socket.quantumRoom = room;

  let subscriber: Redis | null = null;
  let redisReady = false;
  const channel = `quantum:room:${room}`;

  const sendToSocket = (payload: string) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(payload);
  };

  // Redis is optional for clients on the same Function instance.
  // It is required only to relay messages between different instances.
  if (redisUrl && publisher) {
    subscriber = new Redis(redisUrl, { maxRetriesPerRequest: 2 });

    subscriber.on("message", (receivedChannel, raw) => {
      if (receivedChannel !== channel) return;
      try {
        const packet = JSON.parse(raw) as RelayPacket;
        if (packet.origin !== INSTANCE_ID) sendToSocket(JSON.stringify(packet.data));
      } catch {
        // Ignore malformed Redis messages.
      }
    });

    subscriber.subscribe(channel)
      .then(() => { redisReady = true; })
      .catch(() => {
        redisReady = false;
        subscriber?.disconnect();
        subscriber = null;
      });
  }

  socket.on("message", async (buffer) => {
    const raw = buffer.toString();
    if (raw.length > 24 * 1024) return;

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    // Deliver to every player in this room on this Function instance.
    for (const client of wss.clients as Set<RoomSocket>) {
      if (client.quantumRoom === room && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(data));
      }
    }

    // If Redis is configured and subscribed, relay to other Function instances.
    if (publisher && redisReady) {
      try {
        await publisher.publish(channel, JSON.stringify({ origin: INSTANCE_ID, data }));
      } catch {
        // Keep local play working if the cross-instance relay is temporarily down.
      }
    }
  });

  const cleanup = () => {
    if (subscriber) subscriber.disconnect();
    subscriber = null;
  };
  socket.on("close", cleanup);
  socket.on("error", cleanup);
});

export default server;
