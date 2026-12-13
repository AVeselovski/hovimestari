import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// Icon: the app's outline icons, each one path in a 24-unit viewBox, drawn
// at stroke 1.5. Each icon is decorative (aria-hidden): the control that
// holds it carries the accessible name. The Google mark is a brand mark in
// its own colours and lives in GoogleSignInButton.
//
// Two sets. Most icons are Heroicons v2 outline paths (MIT licence,
// Tailwind Labs). Heroicons has no pot, cutlery, person-as-owner, database,
// barcode or apple glyph that reads at 16 px, so the five kind marks
// (`kindRecipe`, `kindMeal`, `kindOwnFood`, `kindFineliFood`, `kindOffFood`)
// and the Library's Foods segment (`foods`) are Lucide's `cooking-pot`,
// `utensils`, `user-round`, `database`, `scan-barcode` and `apple` (ISC
// licence, Lucide contributors), each joined into one path and drawn to sit
// in Heroicons' frame at 16 px and stroke 1.5.
// ---------------------------------------------------------------------------

export const ICONS = {
  day: "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5",
  recipes:
    "M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25",
  groceries:
    "M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007ZM8.625 10.5a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm7.5 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z",
  settings:
    "M10.343 3.94c.09-.542.56-.94 1.11-.94h1.093c.55 0 1.02.398 1.11.94l.149.894c.07.424.384.764.78.93.398.164.855.142 1.205-.108l.737-.527a1.125 1.125 0 011.45.12l.773.774c.39.389.44 1.002.12 1.45l-.527.737c-.25.35-.272.806-.107 1.204.165.397.505.71.93.78l.893.15c.543.09.94.56.94 1.109v1.094c0 .55-.397 1.02-.94 1.11l-.893.149c-.425.07-.765.383-.93.78-.165.398-.143.854.107 1.204l.527.738c.32.447.269 1.06-.12 1.45l-.774.773a1.125 1.125 0 01-1.449.12l-.738-.527c-.35-.25-.806-.272-1.203-.107-.397.165-.71.505-.781.929l-.149.894c-.09.542-.56.94-1.11.94h-1.094c-.55 0-1.019-.398-1.11-.94l-.148-.894c-.071-.424-.384-.764-.781-.93-.398-.164-.854-.142-1.204.108l-.738.527c-.447.32-1.06.269-1.45-.12l-.773-.774a1.125 1.125 0 01-.12-1.45l.527-.737c.25-.35.273-.806.108-1.204-.165-.397-.505-.71-.93-.78l-.894-.15c-.542-.09-.94-.56-.94-1.109v-1.094c0-.55.398-1.02.94-1.11l.894-.149c.424-.07.765-.383.93-.78.165-.398.143-.854-.108-1.204l-.526-.738a1.125 1.125 0 01.12-1.45l.773-.773a1.125 1.125 0 011.45-.12l.737.527c.35.25.807.272 1.204.107.397-.165.71-.505.78-.929l.15-.894zM15 12a3 3 0 11-6 0 3 3 0 016 0z",
  sun: "M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z",
  moon: "M21.752 15.002A9.72 9.72 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998Z",
  device:
    "M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3",
  chevronLeft: "M15.75 19.5L8.25 12l7.5-7.5",
  chevronRight: "M8.25 4.5l7.5 7.5-7.5 7.5",
  chevronDown: "M19.5 8.25l-7.5 7.5-7.5-7.5",
  close: "M6 18L18 6M6 6l12 12",
  /** The camera button in the log sheet's search field, and the scanner when the camera cannot run. */
  camera:
    "M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316ZM16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z",
  /** The scanner's Torch, outlined while it is off and filled while it is on. */
  bolt: "m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z",
  search: "m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z",
  star: "M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z",
  /** The recipes' Filter, beside their search field. */
  filter:
    "M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 0 1-.659 1.591l-5.432 5.432a2.25 2.25 0 0 0-.659 1.591v2.927a2.25 2.25 0 0 1-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 0 0-.659-1.591L3.659 7.409A2.25 2.25 0 0 1 3 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0 1 12 3Z",
  /** An arrow turning back: puts a stepper's number back, such as a recipe's own servings. */
  revert: "M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3",
  plus: "M12 4.5v15m7.5-7.5h-15",
  /** Slots with a plus in an empty one: Fill, which proposes entries for the days' open slots. */
  squaresPlus:
    "M13.5 16.875h3.375m0 0h3.375m-3.375 0V13.5m0 3.375v3.375M6 10.5h2.25a2.25 2.25 0 0 0 2.25-2.25V6a2.25 2.25 0 0 0-2.25-2.25H6A2.25 2.25 0 0 0 3.75 6v2.25A2.25 2.25 0 0 0 6 10.5Zm0 9.75h2.25A2.25 2.25 0 0 0 10.5 18v-2.25a2.25 2.25 0 0 0-2.25-2.25H6a2.25 2.25 0 0 0-2.25 2.25V18A2.25 2.25 0 0 0 6 20.25Zm9.75-9.75H18a2.25 2.25 0 0 0 2.25-2.25V6A2.25 2.25 0 0 0 18 3.75h-2.25A2.25 2.25 0 0 0 13.5 6v2.25a2.25 2.25 0 0 0 2.25 2.25Z",
  ellipsis:
    "M6.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM12.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM18.75 12a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z",
  minus: "M19.5 12h-15",
  pencil:
    "m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125",
  /** An empty circle: a planned entry's mark. */
  circle: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  /** The same circle, drawn dashed: a planned entry on a future day, which cannot be marked. */
  circleDashed: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  /** A filled circle with a check cut out of it: an eaten entry's mark. Drawn solid. */
  checkCircle:
    "M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z",
  /** An arrow out of a box: a link that leaves the app, such as a grocery line's store search. */
  externalLink:
    "M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25",
  /** A recipe's kind mark: a cooking pot with its lid lifted (Lucide `cooking-pot`). */
  kindRecipe:
    "M2.75 12h18.5M19.75 12v7.75a2 2 0 0 1-2 2H6.25a2 2 0 0 1-2-2V12M4.25 8.25l15.5-3.875M8.86 7.1l-.4-1.6a2 2 0 0 1 1.45-2.43l1.94-.48a2 2 0 0 1 2.43 1.46l.4 1.6",
  /** A saved meal's kind mark: a fork and a knife (Lucide `utensils`). */
  kindMeal:
    "M3.75 2.75v6.5c0 1.1.9 2 2 2h3a2 2 0 0 0 2-2v-6.5M7.25 2.75v18.5M20.25 14.75v-12a4.5 4.5 0 0 0-4.5 4.5v5.5a2 2 0 0 0 2 2h2.5Zm0 0v6.5",
  /** An own food's kind mark: a person (Lucide `user-round`). */
  kindOwnFood: "M16.5 7.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM19.5 21.25a7.5 7.5 0 0 0-15 0",
  /** A Fineli food's kind mark on a food row: a database, three stacked discs (Lucide `database`). */
  kindFineliFood: "M21 5.25a9 3 0 1 1-18 0 9 3 0 0 1 18 0ZM3 5.25v13.5a9 3 0 0 0 18 0V5.25M3 12a9 3 0 0 0 18 0",
  /** An Open Food Facts product's kind mark on a food row: a barcode in a scanner's corners (Lucide `scan-barcode`). */
  kindOffFood:
    "M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M8 7v10M12 7v10M17 7v10",
  /** The Library's Foods segment: an apple, standing for every food of any source (Lucide `apple`). Never a row's mark. */
  foods:
    "M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06ZM10 2c1 .5 2 2 2 5",
} as const;

/** Icons drawn as one solid shape with holes, not as an outline. */
const SOLID: ReadonlySet<string> = new Set(["checkCircle"]);
/** Icons whose outline is dashed. */
const DASHED: ReadonlySet<string> = new Set(["circleDashed"]);

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  className?: string;
  /** Stroke weight in the 24-unit viewBox, so the rendered width is `strokeWidth × size / 24`. */
  strokeWidth?: number;
  /** Fills the shape in the current colour as well as drawing its outline, such as a marked favourite's star. */
  filled?: boolean;
}

export function Icon({ name, className = "h-5 w-5", strokeWidth = 1.5, filled = false }: IconProps): ReactElement {
  const solid = SOLID.has(name);
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill={filled || solid ? "currentColor" : "none"}
      viewBox="0 0 24 24"
      stroke={solid ? "none" : "currentColor"}
      strokeWidth={strokeWidth}
    >
      <path
        strokeLinecap={DASHED.has(name) ? "butt" : "round"}
        strokeLinejoin="round"
        strokeDasharray={DASHED.has(name) ? "3.53 3.53" : undefined}
        fillRule={solid ? "evenodd" : undefined}
        clipRule={solid ? "evenodd" : undefined}
        d={ICONS[name]}
      />
    </svg>
  );
}
