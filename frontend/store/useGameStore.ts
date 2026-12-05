import { create } from "zustand";

export type Role = "jumper" | "teammate" | "spectator";
export type Advice = "left" | "right" | "unsure" | "none";
export type PaneSide = 0 | 1;
export type DecryptStatus = "idle" | "signing" | "decrypting" | "ready" | "error";

type RowResult = { row: number; side: PaneSide; safe: boolean };

type GameState = {
  gameId: bigint | null;
  seat: number | null; // 0..3, null = not a player
  role: Role;
  state: number; // enum index from contract
  currentRow: number;
  advice: Record<number, Record<number, Advice>>; // advice[row][seat]
  results: RowResult[];
  isImposter: boolean | null;
  myRowValues: Record<number, boolean>; // teammate's decrypted rows
  decryptStatus: DecryptStatus;
  decryptError: string | null;
  peeksRemaining: number;
};

const initial: GameState = {
  gameId: null,
  seat: null,
  role: "spectator",
  state: 0,
  currentRow: 0,
  advice: {},
  results: [],
  isImposter: null,
  myRowValues: {},
  decryptStatus: "idle",
  decryptError: null,
  peeksRemaining: 2,
};

type Actions = {
  reset: () => void;
  setGame: (gameId: bigint, seat: number | null) => void;
  setState: (state: number, currentRow: number) => void;
  setAdvice: (row: number, seat: number, side: Advice) => void;
  pushResult: (r: RowResult) => void;
  setDecrypt: (status: DecryptStatus, error?: string | null) => void;
  setRole: (isImposter: boolean) => void;
  recordRowValue: (row: number, value: boolean) => void;
  consumePeek: () => void;
};

export const useGameStore = create<GameState & Actions>((set) => ({
  ...initial,
  reset: () => set(initial),
  setGame: (gameId, seat) =>
    set({
      gameId,
      seat,
      role: seat === 0 ? "jumper" : seat !== null && seat >= 1 && seat <= 3 ? "teammate" : "spectator",
    }),
  setState: (state, currentRow) => set({ state, currentRow }),
  setAdvice: (row, seat, side) =>
    set((s) => ({ advice: { ...s.advice, [row]: { ...(s.advice[row] ?? {}), [seat]: side } } })),
  pushResult: (r) => set((s) => ({ results: [...s.results, r] })),
  setDecrypt: (status, error = null) => set({ decryptStatus: status, decryptError: error }),
  setRole: (isImposter) => set({ isImposter }),
  recordRowValue: (row, value) => set((s) => ({ myRowValues: { ...s.myRowValues, [row]: value } })),
  consumePeek: () => set((s) => ({ peeksRemaining: Math.max(0, s.peeksRemaining - 1) })),
}));
