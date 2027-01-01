import type { SaveStorage } from "../save/storage";

export interface Desktop extends SaveStorage {
  quit(): void;
  achieve(id: string): void;
  full(): void;
  isFull(): boolean;
}
declare global {
  interface Window {
    desk?: Desktop;
  }
}

export const desk = window.desk;
