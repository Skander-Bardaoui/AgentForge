import type { AgentFileKind, AgentId } from './types';

export interface AgentPathConfig {
  /** Root instruction file, relative to the project folder. */
  instructionsFile: string;
  /** Directory that receives generated skills or rules. */
  skillsDir: string;
  /** Template for one generated skill or rule. `{skill}` is replaced with the skill ID. */
  skillFileTemplate: string;
  /** How generated skill documents are labelled by the target tool. */
  skillKind: Extract<AgentFileKind, 'skill' | 'rule'>;
  /** Heading used in the root instruction file. */
  skillsHeading: string;
}

export const AGENT_PATHS: Readonly<Record<AgentId, AgentPathConfig>> = {
  'claude-code': {
    instructionsFile: 'CLAUDE.md',
    skillsDir: '.claude/skills',
    skillFileTemplate: '.claude/skills/{skill}/SKILL.md',
    skillKind: 'skill',
    skillsHeading: 'Project skills',
  },
  opencode: {
    instructionsFile: 'AGENTS.md',
    skillsDir: '.opencode/skills',
    skillFileTemplate: '.opencode/skills/{skill}/SKILL.md',
    skillKind: 'skill',
    skillsHeading: 'Project skills',
  },
  qoder: {
    instructionsFile: 'AGENTS.md',
    skillsDir: '.qoder/rules',
    skillFileTemplate: '.qoder/rules/{skill}.md',
    skillKind: 'rule',
    skillsHeading: 'Project rules',
  },
};

export function agentSkillPath(agentId: AgentId, skillId: string): string {
  return AGENT_PATHS[agentId].skillFileTemplate.replace('{skill}', skillId);
}
