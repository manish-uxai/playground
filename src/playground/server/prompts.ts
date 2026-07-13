export function buildIterationPrompt(opts: {
  originPath: string;
  userPrompt: string;
  frameId: string;
  iterationNumber: number;
  iterationsDir: string;
}): string {
  const { originPath, userPrompt, frameId, iterationNumber, iterationsDir } = opts;
  const outputPath = `${iterationsDir.replace(/\\/g, '/')}/${frameId}.iteration-${iterationNumber}.tsx`;
  return `You are editing a single React component for a design iteration.

Read the current component at: ${originPath}

Produce a complete, standalone, self contained TypeScript React component that applies this change:
${userPrompt}

Rules:
- Write the full component. Do not write a diff or partial file.
- Keep the same default export shape and props so it renders in isolation.
- Use only Tailwind classes that map to the project theme tokens. Do not introduce hardcoded hex colors or arbitrary pixel values when a theme token exists.
- Do not add new dependencies.

Write the result to exactly this path, creating the folder if needed:
${outputPath}

Write only that one file. Do not modify any other file.`;
}

export const VARIANT_PROMPT =
  'Produce a distinct layout and style variation that keeps the same content and purpose.';

export function buildAuditPrompt(path: string, hasDesignReviewSkill: boolean): string {
  const skillInstruction = hasDesignReviewSkill
    ? 'Use the design-review skill installed in this project. Run a design system integrity review on the file and stay in the design system integrity lane.'
    : `Review the file for:
- Spacing rhythm
- Visual hierarchy
- Token consistency
- State coverage
- Accessibility`;

  return `Perform a read-only design review of the component at: ${path}

${skillInstruction}

Return concise findings as markdown. Do not modify any files.`;
}
