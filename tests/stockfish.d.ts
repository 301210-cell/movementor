declare module 'stockfish' {
  interface NodeEngine {
    processCommand(cmd: string): void;
    terminate(): void;
  }
  export default function createEngine(flavor: string, onMessage: (line: string) => void): NodeEngine;
}
