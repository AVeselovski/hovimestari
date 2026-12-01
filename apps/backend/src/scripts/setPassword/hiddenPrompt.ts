import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** The prompt closed before it had an answer: Ctrl-D, Ctrl-C or a lost terminal. */
export class PromptClosedError extends Error {
  constructor() {
    super("The prompt closed before an answer.");
  }
}

/**
 * One prompt on the terminal for the whole run, which echoes nothing typed.
 * Every line is queued as it arrives, so lines typed ahead or pasted together
 * answer the questions in turn. A question asked once the input has closed,
 * or pending when it closes, rejects with PromptClosedError.
 */
export function hiddenPrompt(
  input: NodeJS.ReadableStream,
  output: NodeJS.WritableStream,
): { ask(prompt: string): Promise<string>; close(): void } {
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = createInterface({ input, output: silent, terminal: true, historySize: 0 });
  const lines: string[] = [];
  let waiting: { resolve(line: string): void; reject(err: Error): void } | undefined;
  let closed = false;

  rl.on("line", (line) => {
    if (waiting) {
      const { resolve } = waiting;
      waiting = undefined;
      resolve(line);
    } else {
      lines.push(line);
    }
  });
  rl.on("close", () => {
    closed = true;
    waiting?.reject(new PromptClosedError());
    waiting = undefined;
  });
  // Ctrl-C in raw mode reaches readline, not the process.
  rl.on("SIGINT", () => rl.close());

  return {
    async ask(prompt) {
      output.write(prompt);
      const queued = lines.shift();
      const answer =
        queued ??
        (await new Promise<string>((resolve, reject) => {
          if (closed) reject(new PromptClosedError());
          else waiting = { resolve, reject };
        }));
      output.write("\n");
      return answer;
    },
    close: () => rl.close(),
  };
}
