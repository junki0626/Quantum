QUANTUM - VERCEL WEBSOCKET BUILD

FILES
- index.html: Quantum game. BOT mode is retained; ONLINE mode uses WebSocket.
- api/ws.ts: Vercel WebSocket endpoint. Same-Function room messaging works without Redis.
- package.json: ws + ioredis dependencies.
- vercel.json: WebSocket Function duration.

DEPLOY
1. Put these files in the root of your Vercel project. Keep api/ws.ts inside the api/ folder.
2. In Vercel Project Settings -> Functions, make sure Fluid Compute is enabled.
3. Deploy the project.
4. For a same-Function test, open the deployed site in two browser tabs, create a room in one, and join with its six-digit code in the other.
5. To relay rooms across different Vercel Function instances, create an Upstash Redis database and add its Redis protocol URL (rediss://...) as the REDIS_URL environment variable. Do not use the REST URL or REST token. Redeploy after adding the variable.

IMPORTANT
- Redis is OPTIONAL for local room messaging when both players land on the same Function instance.
- Redis is REQUIRED for reliable room messaging when players land on different Function instances.
- Vercel WebSocket connections close when the Function reaches its maximum duration. This prototype does not yet automatically reconnect and rejoin after that happens.
- Use the deployed https:// URL. A file:// URL cannot reach /api/ws.
