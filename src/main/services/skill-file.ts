import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { z } from 'zod';

export const SKILL_FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

const skillMetadataSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
});

export class SkillFileError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'SkillFileError';
  }
}

export interface SkillFileParts {
  name: string;
  description: string;
  body: string;
}

export function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : '<root>';
      return `${path}: ${issue.message}`;
    })
    .join('; ');
}

export function parseSkillFile(content: string, location: string): SkillFileParts {
  const match = SKILL_FRONTMATTER_PATTERN.exec(content);

  if (!match) {
    throw new SkillFileError(
      `Skill file at ${location} must start with YAML frontmatter containing name and description.`,
    );
  }

  let document: unknown;

  try {
    document = parseYaml(match[1] ?? '');
  } catch (error) {
    throw new SkillFileError(`Invalid YAML frontmatter at ${location}.`, { cause: error });
  }

  const result = skillMetadataSchema.safeParse(document);

  if (!result.success) {
    throw new SkillFileError(
      `Skill file at ${location} must define a non-empty name and description in YAML frontmatter: ${formatZodIssues(result.error)}.`,
    );
  }

  return {
    name: result.data.name,
    description: result.data.description,
    body: content.slice(match[0].length).trim(),
  };
}

export function serializeSkillFile(name: string, description: string, body: string): string {
  const frontmatter = stringifyYaml({
    name: name.trim(),
    description: description.trim(),
  }).trimEnd();

  return `---\n${frontmatter}\n---\n\n${body.trim()}\n`;
}
