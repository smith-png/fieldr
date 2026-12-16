import { chooseBestMove } from './aiSearch';
import type { ChessMoveInput, Difficulty } from './types';

export interface AiWorkerRequest {
  id: number;
  fen: string;
  difficulty: Difficulty;
}

export interface AiWorkerResponse {
  id: number;
  move: ChessMoveInput | null;
}

self.onmessage = (event: MessageEvent<AiWorkerRequest>) => {
  const { id, fen, difficulty } = event.data;
  const move = chooseBestMove(fen, difficulty);
  const response: AiWorkerResponse = { id, move };
  self.postMessage(response);
};
