declare module 'ws' {
  import type { EventEmitter } from 'node:events';
  export class WebSocket extends EventEmitter {
    static readonly OPEN = 1;
    readyState: number;
    send(data: string | Uint8Array | Buffer): void;
    ping(): void;
    close(code?: number, reason?: string): void;
    terminate(): void;
  }
  export class WebSocketServer extends EventEmitter {
    constructor(options: Record<string, unknown>);
    clients: Set<WebSocket>;
    close(cb?: () => void): void;
  }
}
