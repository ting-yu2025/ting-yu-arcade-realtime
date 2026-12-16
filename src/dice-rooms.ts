import { randomBytes } from 'node:crypto';
import { isHigherBid, resolveChallenge, rollDice, type Bid, type DiceView } from '@ting-yu/arcade-core';

export type DicePlayer = {
  id: string; name: string; connected: boolean; diceCount: number; dice: number[];
};
export type DiceRoom = {
  id: string;
  players: DicePlayer[];
  status: 'waiting' | 'playing' | 'finished';
  turnIndex: number;
  lastBid: { playerId: string; bid: Bid } | null;
  lastChallenge: DiceView['lastChallenge'];
  winnerId: string | null;
};

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 6;

export class DiceRooms {
  private rooms = new Map<string, DiceRoom>();

  create(player: Pick<DicePlayer, 'id' | 'name'>): DiceRoom {
    let id: string;
    do id = randomBytes(4).toString('hex'); while (this.rooms.has(id));
    const room: DiceRoom = {
      id, players: [{ ...player, connected: false, diceCount: 5, dice: [] }],
      status: 'waiting', turnIndex: 0, lastBid: null, lastChallenge: null, winnerId: null
    };
    this.rooms.set(id, room);
    return room;
  }

  get(id: string): DiceRoom | undefined { return this.rooms.get(id); }

  join(id: string, player: Pick<DicePlayer, 'id' | 'name'>): DiceRoom {
    const room = this.requireRoom(id);
    if (room.status !== 'waiting' || room.players.length >= MAX_PLAYERS ||
        room.players.some((p) => p.id === player.id)) throw new Error('Cannot join this room');
    room.players.push({ ...player, connected: false, diceCount: 5, dice: [] });
    return room;
  }

  start(id: string, playerId: string, random: () => number = Math.random): DiceRoom {
    const room = this.requireRoom(id);
    if (!room.players.some((p) => p.id === playerId)) throw new Error('Not a player');
    if (room.status !== 'waiting') throw new Error('Game already started');
    if (room.players.length < MIN_PLAYERS || room.players.some((p) => !p.connected)) {
      throw new Error('At least three players must be connected');
    }
    room.players.forEach((p) => { p.dice = rollDice(p.diceCount, random); });
    room.status = 'playing';
    return room;
  }

  setConnected(id: string, playerId: string, connected: boolean): DiceRoom {
    const room = this.requireRoom(id);
    this.requirePlayer(room, playerId).connected = connected;
    return room;
  }

  bid(id: string, playerId: string, bid: Bid): DiceRoom {
    const room = this.requireTurn(id, playerId);
    const totalDice = room.players.reduce((sum, p) => sum + p.diceCount, 0);
    if (!isHigherBid(bid, room.lastBid?.bid ?? null) || bid.quantity > totalDice) {
      throw new Error('Bid must raise the previous bid and stay within the dice count');
    }
    room.lastBid = { playerId, bid };
    room.lastChallenge = null;
    room.turnIndex = this.nextActiveIndex(room, room.turnIndex);
    return room;
  }

  challenge(id: string, playerId: string, random: () => number = Math.random): DiceRoom {
    const room = this.requireTurn(id, playerId);
    if (!room.lastBid) throw new Error('There is no bid to challenge');
    const revealed = Object.fromEntries(room.players.filter((p) => p.diceCount > 0)
      .map((p) => [p.id, [...p.dice]]));
    const challengedBid = room.lastBid.bid;
    const result = resolveChallenge(challengedBid, Object.values(revealed));
    const loserId = result.loser === 'bidder' ? room.lastBid.playerId : playerId;
    const loser = this.requirePlayer(room, loserId);
    loser.diceCount--;
    room.lastChallenge = { challengerId: playerId, loserId, bid: challengedBid,
      matching: result.matching, dice: revealed };
    room.lastBid = null;
    const active = room.players.filter((p) => p.diceCount > 0);
    if (active.length === 1) {
      room.status = 'finished';
      room.winnerId = active[0].id;
      room.turnIndex = room.players.indexOf(active[0]);
    } else {
      room.turnIndex = loser.diceCount > 0 ? room.players.indexOf(loser)
        : this.nextActiveIndex(room, room.players.indexOf(loser));
      room.players.forEach((p) => { p.dice = rollDice(p.diceCount, random); });
    }
    return room;
  }

  view(id: string, playerId: string): DiceView {
    const room = this.requireRoom(id);
    const player = this.requirePlayer(room, playerId);
    return this.makeView(room, playerId, [...player.dice]);
  }

  spectatorView(id: string): DiceView {
    return this.makeView(this.requireRoom(id), null, []);
  }

  private makeView(room: DiceRoom, yourId: string | null, yourDice: number[]): DiceView {
    return {
      roomId: room.id, yourId, status: room.status,
      players: room.players.map((p) => ({
        id: p.id, name: p.name, connected: p.connected, diceCount: p.diceCount
      })),
      yourDice,
      turnPlayerId: room.status === 'playing' ? room.players[room.turnIndex].id : null,
      lastBid: room.lastBid,
      lastChallenge: room.lastChallenge,
      winnerId: room.winnerId
    };
  }

  private requireRoom(id: string): DiceRoom {
    const room = this.rooms.get(id);
    if (!room) throw new Error('Room not found');
    return room;
  }

  private requirePlayer(room: DiceRoom, playerId: string): DicePlayer {
    const player = room.players.find((p) => p.id === playerId);
    if (!player) throw new Error('Not a player in this room');
    return player;
  }

  private requireTurn(id: string, playerId: string): DiceRoom {
    const room = this.requireRoom(id);
    this.requirePlayer(room, playerId);
    if (room.status !== 'playing' || room.players[room.turnIndex].id !== playerId) {
      throw new Error('Wait for your turn');
    }
    return room;
  }

  private nextActiveIndex(room: DiceRoom, index: number): number {
    for (let step = 1; step <= room.players.length; step++) {
      const next = (index + step) % room.players.length;
      if (room.players[next].diceCount > 0) return next;
    }
    throw new Error('No active player');
  }
}
