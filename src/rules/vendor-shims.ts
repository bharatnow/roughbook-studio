// What the copied rules and checks (src/rules/vendor/) import from backend files that are not
// copied: only the types they use, by hand. houseChecks.ts and the craft floor, the detector and
// the native floor read the backend's Finding from its checks.ts, whose code and message the
// studio's own Finding has, with `blocks` for a floor's; technique.ts reads the shape of a web
// sketch's extra tool, which the studio never runs; registrySketch.ts reads the registry's entry
// types; the detector's designSystemFonts reads a project's Design System type faces, which the
// studio never calls.

/** One thing a check found: the code the backend records, the sentence the designer reads. */
export type Finding = { code: string; message: string; blocks?: true };

/** What a sketch's extra tool answers. */
export type ExtraToolOutcome = { content: string; isError: boolean };

/** A sketch's extra tool, as the backend offers it to the model: only its shape. */
export type ExtraTool = {
  tool: { name: string; description: string; input: Record<string, unknown> };
  run(input: Record<string, unknown>, context: unknown): Promise<ExtraToolOutcome>;
};

/** A rule's words in one place: the text, or what writes it from the project. */
export type RuleWords = string | ((...args: never[]) => string);

/** One rule of the registry (the backend's utils/rules/registry/types.ts): only what is read. */
export type RuleEntry = {
  id: string;
  kind: string;
  summary: string;
  words: Record<string, RuleWords>;
  usedIn: string[];
  checkedBy?: string[];
  plan?: string;
};

/** A project, as far as the detector's designSystemFonts reads it. */
export type Project = {
  designSystem: {
    typography: Record<'display' | 'heading' | 'body' | 'mono', { value: string }>;
  };
};
