import "dotenv/config";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { db, pool } from "../../db/index.js";
import { setPasswordByHand } from "./setPassword.js";

// The operator's set-password command:
//   pnpm --filter @hovimestari/backend user:set-password <email>
// or, from the built image, in a terminal on the machine:
//   fly ssh console --pty -C "node /app/apps/backend/dist/scripts/setPassword/index.js <email>"
// It loads the app's env, which the machine's secrets satisfy, and uses only
// the database. docs/features/authentication.md says what it does.

/** Asks for one line on the terminal and echoes nothing of it. Ctrl-C ends the command with nothing changed. */
function readHidden(prompt: string): Promise<string> {
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: true });
  process.stdout.write(prompt);
  return new Promise((resolve) => {
    rl.on("SIGINT", () => {
      rl.close();
      process.stdout.write("\nNothing changed.\n");
      process.exit(1);
    });
    rl.question("", (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

const code = await setPasswordByHand(db, process.argv.slice(2), {
  interactive: process.stdin.isTTY === true,
  readPassword: readHidden,
  out: (line) => console.log(line),
  err: (line) => console.error(line),
})
  .catch((err: unknown) => {
    console.error(`Setting the password failed: ${err instanceof Error ? err.message : String(err)}. Nothing changed.`);
    return 1;
  })
  .finally(() => pool.end().catch(() => {}));
process.exit(code);
