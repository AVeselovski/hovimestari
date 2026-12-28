---
name: Meal description, web half
description: Why the description sits last and is sent only when changed, what the web does not parse, and the retry that needs it sent again
type: project
---

- **The field sits after the figures, not before.** Measured at 390 by 844: before them it took Carbohydrates and Fat, both required, under the footer. After them the four figures stay in view and the label shows. It is also where an estimate's note is.
- **The web parses no answer with the shared schemas**, so a schema's `.default(null)` never runs on the device. A field an older server leaves out is `undefined` at run time whatever its type says. Test with the key deleted, not with null. The other way round too: a newer server's unknown value reaches a `switch` with no default, which is how an unknown Activity field crashed the sheet.
- **"Send only when changed" needs a memory.** An edit that timed out may have stored the new text. Put back to what the form opened with, the text then looks unchanged and would be left out. Once an edit sent the field, every later save of that open sends it.
- **Compare what would be sent, not what was typed.** A space typed in a blank field differs as text, trims to null and would remove the stored text.
- **`field-sizing: content` ignores `rows`.** `rows` is only the height in a browser without it. Chromium grows the box and scrolls the sheet to the caret on its own.
