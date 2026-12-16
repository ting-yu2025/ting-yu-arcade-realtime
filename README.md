# Ting-Yu Arcade Realtime

This service owns active Liar's Dice rooms, WebSocket connections, presence, and chat. The API still owns login and MongoDB. Moving live sockets here means an API deploy does not disconnect active players.

## Run locally

Copy `.env.example` to `.env` and set two different random secrets of at least 32 characters. Set the same `SERVICE_SECRET` in the API. Set `API_BASE_URL` to the API's URL. Then run `npm ci`, `npm test`, and `npm run dev`.

The API calls `/internal/dice/*` and `/internal/chat/ticket` with `x-service-secret`. The realtime service calls the API with the same header to save completed games and chat messages. Those internal routes reject calls without the secret. Socket tickets use a separate `SOCKET_TICKET_SECRET` and expire after 20 seconds.

`GET /health` reports that this service is running. Render should use `npm ci && npm run build` as its build command and `npm start` as its start command. Set `API_BASE_URL`, `SERVICE_SECRET`, and `SOCKET_TICKET_SECRET` in Render. Set the realtime URL as `REALTIME_BASE_URL` in the API and frontend services.
