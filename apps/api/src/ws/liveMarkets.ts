import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';

let wss: WebSocketServer | null = null;

export function initLiveMarketWs(server: Server): void {
  wss = new WebSocketServer({ server, path: '/ws/markets' });
  wss.on('connection', (socket) => {
    socket.send(JSON.stringify({ type: 'CONNECTED', timestamp: new Date().toISOString() }));
  });
}

export function broadcastGlobalSync(eventType: string, marketId?: string): void {
  if (!wss) return;
  const msg = JSON.stringify({ type: 'MARKETS_SYNC', eventType, marketId: marketId ?? null, timestamp: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

export function broadcastMarketUpdate(payload: {
  marketId: string;
  prices: Array<{ outcomeId: string; code: string; price: number; decimalOdds: number }>;
  totalVolumeKobo: number;
}): void {
  if (!wss) return;
  const msg = JSON.stringify({ type: 'MARKET_UPDATE', ...payload, timestamp: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}
