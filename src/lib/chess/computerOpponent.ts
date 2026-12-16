import type { AiWorkerRequest, AiWorkerResponse } from './aiWorker';
import type { ChessMoveInput, Difficulty, OpponentAdapter } from './types';

export class ComputerOpponent implements OpponentAdapter {
  private worker: Worker | null = null;
  private nextId = 1;
  private pendingId: number | null = null;
  private pendingResolve: ((move: ChessMoveInput | null) => void) | null = null;
  private disposed = false;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./aiWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event: MessageEvent<AiWorkerResponse>) => {
        const { id, move } = event.data;
        if (this.pendingId === id && this.pendingResolve) {
          const resolve = this.pendingResolve;
          this.pendingId = null;
          this.pendingResolve = null;
          resolve(move);
        }
      };
      this.worker.onerror = () => {
        if (this.pendingResolve) {
          const resolve = this.pendingResolve;
          this.pendingId = null;
          this.pendingResolve = null;
          resolve(null);
        }
      };
    }
    return this.worker;
  }

  requestMove(request: { fen: string; difficulty: Difficulty }): Promise<ChessMoveInput | null> {
    if (this.disposed) return Promise.resolve(null);
    this.cancelPending();

    const worker = this.ensureWorker();
    const id = this.nextId++;
    this.pendingId = id;

    return new Promise<ChessMoveInput | null>((resolve) => {
      this.pendingResolve = resolve;
      const payload: AiWorkerRequest = {
        id,
        fen: request.fen,
        difficulty: request.difficulty,
      };
      worker.postMessage(payload);
    });
  }

  cancelPending(): void {
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingId = null;
      this.pendingResolve = null;
      resolve(null);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.cancelPending();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
