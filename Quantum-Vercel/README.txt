QUANTUM - VERCEL WEBSOCKET BUILD

FILES
- index.html: existing Quantum game, BOT mode retained, online mode switched from PeerJS to WebSocket.
- api/ws.ts: Vercel WebSocket endpoint; relays room messages across Function instances through Redis Pub/Sub.
- package.json: ws + ioredis dependencies.
- vercel.json: WebSocket function duration.

DEPLOY
1. Put these files in the root of a Vercel project (keep api/ws.ts under api/).
2. In the Vercel project, add an Upstash Redis database from Storage/Marketplace.
3. Add the Redis connection URL as an environment variable named REDIS_URL. Use the Redis protocol URL (rediss://...), not the REST URL or REST token.
4. Run npm install locally, then commit/push or deploy with Vercel.
5. Open the deployed site in two separate browsers/devices. Create a room on one, enter its six-digit code on the other.

IMPORTANT
- This build needs Redis because Vercel may place the two WebSocket connections on different Function instances.
- Enable Fluid Compute in Vercel project settings if the project predates its default enablement, then redeploy.
- Vercel WebSocket connections are finite-lived; the current prototype does not yet implement automatic reconnect/rejoin.
- Test the deployed URL; plain file:// testing cannot use this WebSocket endpoint.
