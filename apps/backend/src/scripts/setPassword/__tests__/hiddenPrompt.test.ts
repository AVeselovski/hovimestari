import { describe, expect, it } from "@jest/globals";
import { PassThrough } from "node:stream";
import { hiddenPrompt, PromptClosedError } from "../hiddenPrompt.js";

// The set-password command's terminal prompt, fed a stream in place of the
// keyboard. Lines that arrive together, as in a paste, answer the questions in
// turn, and a prompt that closes before an answer ends the run.

function keyboard() {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = "";
  output.on("data", (chunk: Buffer) => (shown += chunk.toString()));
  return { input, output, shown: () => shown };
}

describe("hiddenPrompt", () => {
  it("answers both questions from two lines that arrive at once, and echoes neither", async () => {
    const { input, output, shown } = keyboard();
    const prompt = hiddenPrompt(input, output);

    const first = prompt.ask("New password: ");
    input.write("first-line\rsecond-line\r");
    await expect(first).resolves.toBe("first-line");
    await expect(prompt.ask("Type it again: ")).resolves.toBe("second-line");
    prompt.close();

    expect(shown()).toBe("New password: \nType it again: \n");
  });

  it("answers a line typed before its question is asked", async () => {
    const { input, output } = keyboard();
    const prompt = hiddenPrompt(input, output);
    input.write("early\r");
    await new Promise((resolve) => setImmediate(resolve));

    await expect(prompt.ask("New password: ")).resolves.toBe("early");
    prompt.close();
  });

  it("rejects a question when the input ends before an answer, as Ctrl-D does", async () => {
    const { input, output } = keyboard();
    const prompt = hiddenPrompt(input, output);

    const asked = prompt.ask("New password: ");
    input.end();

    await expect(asked).rejects.toBeInstanceOf(PromptClosedError);
    await expect(prompt.ask("Type it again: ")).rejects.toBeInstanceOf(PromptClosedError);
  });

  it("rejects a question when the prompt is closed, as Ctrl-C does", async () => {
    const { input, output } = keyboard();
    const prompt = hiddenPrompt(input, output);

    const asked = prompt.ask("New password: ");
    input.write("\x03");

    await expect(asked).rejects.toBeInstanceOf(PromptClosedError);
  });
});
