# Ting-Yu Arcade Realtime

This service owns active Liar's Dice rooms, WebSocket connections, presence, and chat. The API still owns login and MongoDB. Moving live sockets here means an API deploy does not disconnect active players.

## Run locally

Copy `.env.example` to `.env` and set two different random secrets of at least 32 characters. Set the same `SERVICE_SECRET` in the API. Set `API_BASE_URL` to the API's URL. Then run `npm ci`, `npm test`, and `npm run dev`.

The API calls `/internal/dice/*` and `/internal/chat/ticket` with `x-service-secret`. The realtime service calls the API with the same header to save completed games and chat messages. Those internal routes reject calls without the secret. Socket tickets use a separate `SOCKET_TICKET_SECRET` and expire after 20 seconds.

## WebSocket messages

Every message is JSON with a `type` and a `payload`. The exact TypeScript shapes are exported by `@ting-yu/arcade-core` in `DiceClientMessage`, `DiceServerMessage`, `ChatClientMessage`, and `ChatServerMessage`. The first browser message must be `authenticate` with `{ "ticket": "..." }`.

- Dice clients send `bid` with `{ "quantity": 3, "face": 4 }` or `challenge` with `{}`. The service replies with `state` containing that viewer's `DiceView`, or `error` with `{ "message": "..." }`. Spectators receive public `state` messages but cannot bid or challenge.
- Chat clients send `chat` with `{ "text": "Hello" }`. The service sends `history` with saved messages, `chat` with one server-verified message, or `error` with a message. The sender's name comes from the authenticated account, not from client text.

The service checks the shape and authority of every incoming message before changing a room or saving chat. It sends each player only their own current dice faces; an anonymous spectator receives no private dice.

`GET /health` reports that this service is running. Render should use `npm ci && npm run build` as its build command and `npm start` as its start command. Set `API_BASE_URL`, `SERVICE_SECRET`, and `SOCKET_TICKET_SECRET` in Render. Set the realtime URL as `REALTIME_BASE_URL` in the API and frontend services.
