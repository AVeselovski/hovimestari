import "dotenv/config";
import { db, pool } from "../../db/index.js";
import { hiddenPrompt, PromptClosedError } from "./hiddenPrompt.js";
import { setPasswordByHand } from "./setPassword.js";

// The operator's set-password command:
//   pnpm --filter @hovimestari/backend user:set-password <email>
// or, from the built image, in a terminal on the machine:
//   fly ssh console --pty -C "node /app/apps/backend/dist/scripts/setPassword/index.js <email>"
// It loads the app's env, which the machine's secrets satisfy, and uses only
// the database. docs/features/authentication.md says what it does.

const interactive = process.stdin.isTTY === true;
// Opened only for a terminal: the command refuses any other input before it reads.
const prompt = interactive ? hiddenPrompt(process.stdin, process.stdout) : undefined;

const code = await setPasswordByHand(db, process.argv.slice(2), {
  interactive,
  readPassword: (question) => prompt!.ask(question),
  out: (line) => console.log(line),
  err: (line) => console.error(line),
})
  .catch((err: unknown) => {
    // Ctrl-D, Ctrl-C or a lost terminal before an answer.
    if (err instanceof PromptClosedError) console.error("\nNothing changed.");
    else
      console.error(
        `Setting the password failed: ${err instanceof Error ? err.message : String(err)}. Nothing changed.`,
      );
    return 1;
  })
  .finally(async () => {
    prompt?.close();
    await pool.end().catch(() => {});
  });
process.exit(code);
