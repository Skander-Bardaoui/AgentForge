import type { FrameworkCategory, FrameworkManifest } from '@shared/types';

export type SetupStepId = 'framework' | 'environment' | 'installation' | 'project' | 'ai-agent';

export interface SetupStep {
  id: SetupStepId;
  index: number;
  label: string;
  title: string;
  description: string;
  path: string;
}

export const SETUP_STEPS: readonly SetupStep[] = [
  {
    id: 'framework',
    index: 1,
    label: 'Framework',
    title: 'Select a framework',
    description: 'Choose the stack AgentForge should configure, verify, and document.',
    path: '/framework',
  },
  {
    id: 'environment',
    index: 2,
    label: 'Environment',
    title: 'Verify your environment',
    description: 'Confirm that the required local tools are installed and up to date.',
    path: '/environment',
  },
  {
    id: 'installation',
    index: 3,
    label: 'Installation',
    title: 'Install missing tools',
    description: 'Review every command before it runs. Nothing is installed automatically.',
    path: '/installation',
  },
  {
    id: 'project',
    index: 4,
    label: 'Project',
    title: 'Configure your project',
    description: 'Set the project name, location, and scaffold options for the new workspace.',
    path: '/project',
  },
  {
    id: 'ai-agent',
    index: 5,
    label: 'AI Agent',
    title: 'Prepare your AI agent',
    description: 'Generate project context and skills for the coding agent you use.',
    path: '/ai-agent',
  },
];

export const UTILITY_LINKS = [
  {
    id: 'skills',
    label: 'Skills library',
    description: 'Browse reusable agent skills across the catalog.',
    path: '/skills',
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Manage appearance, language, and workspace data.',
    path: '/settings',
  },
] as const;

export function getSetupStep(id: SetupStepId): SetupStep {
  const step = SETUP_STEPS.find((candidate) => candidate.id === id);

  if (!step) {
    throw new Error(`Unknown setup step: ${id}`);
  }

  return step;
}

export function getStepNeighbor(id: SetupStepId, offset: -1 | 1): SetupStep | null {
  const current = getSetupStep(id);
  return SETUP_STEPS[current.index - 1 + offset] ?? null;
}

export function isSetupStepPath(pathname: string): boolean {
  return SETUP_STEPS.some((step) => pathname.startsWith(step.path));
}

export function formatCategory(category: FrameworkCategory): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export interface RequirementPreview {
  id: string;
  name: string;
  minVersion: string;
  command: string;
}

export type FrameworkLogo = 'spring' | 'nest' | 'react' | 'angular' | 'generic';

export interface FrameworkOption {
  id: string;
  name: string;
  version: string;
  description: string;
  category: FrameworkCategory;
  language: string;
  logo: FrameworkLogo;
  recommended: boolean;
  requirements: readonly RequirementPreview[];
}

export const FRAMEWORKS: readonly FrameworkOption[] = [
  {
    id: 'spring-boot',
    name: 'Spring Boot',
    version: '3.5',
    description: 'Convention-first Java services with production defaults and a mature ecosystem.',
    category: 'backend',
    language: 'Java',
    logo: 'spring',
    recommended: false,
    requirements: [{ id: 'jdk', name: 'JDK', minVersion: '21', command: 'java -version' }],
  },
  {
    id: 'nestjs',
    name: 'NestJS',
    version: '10',
    description: 'Structured TypeScript services with dependency injection and a modular core.',
    category: 'backend',
    language: 'TypeScript',
    logo: 'nest',
    recommended: true,
    requirements: [
      { id: 'node', name: 'Node.js', minVersion: '20.19', command: 'node --version' },
      { id: 'npm', name: 'npm', minVersion: '10', command: 'npm --version' },
      { id: 'nest', name: 'Nest CLI', minVersion: '10', command: 'nest --version' },
    ],
  },
  {
    id: 'react',
    name: 'React',
    version: '19',
    description: 'Component-driven interfaces with Vite, TypeScript, and a focused developer loop.',
    category: 'frontend',
    language: 'TypeScript',
    logo: 'react',
    recommended: false,
    requirements: [
      { id: 'node', name: 'Node.js', minVersion: '20.19', command: 'node --version' },
      { id: 'npm', name: 'npm', minVersion: '10', command: 'npm --version' },
    ],
  },
  {
    id: 'angular',
    name: 'Angular',
    version: '20',
    description: 'An opinionated application platform with routing, forms, and testing built in.',
    category: 'frontend',
    language: 'TypeScript',
    logo: 'angular',
    recommended: false,
    requirements: [
      { id: 'node', name: 'Node.js', minVersion: '20.19', command: 'node --version' },
      { id: 'npm', name: 'npm', minVersion: '10', command: 'npm --version' },
      { id: 'angular-cli', name: 'Angular CLI', minVersion: '19', command: 'ng version' },
    ],
  },
  {
    id: 'laravel',
    name: 'Laravel',
    version: '12',
    description: 'Batteries-included PHP framework with Eloquent, queues, and a full test toolkit.',
    category: 'fullstack',
    language: 'PHP',
    logo: 'generic',
    recommended: false,
    requirements: [
      { id: 'php', name: 'PHP', minVersion: '8.2', command: 'php --version' },
      { id: 'composer', name: 'Composer', minVersion: '2.7', command: 'composer --version' },
    ],
  },
  {
    id: 'symfony',
    name: 'Symfony',
    version: '7.3',
    description: 'Reusable PHP components and a flexible framework for long-lived services.',
    category: 'backend',
    language: 'PHP',
    logo: 'generic',
    recommended: false,
    requirements: [
      { id: 'php', name: 'PHP', minVersion: '8.2', command: 'php --version' },
      { id: 'composer', name: 'Composer', minVersion: '2.7', command: 'composer --version' },
    ],
  },
  {
    id: 'django',
    name: 'Django',
    version: '5.2',
    description: 'Python web framework with an ORM, migrations, admin, and security defaults.',
    category: 'backend',
    language: 'Python',
    logo: 'generic',
    recommended: false,
    requirements: [
      { id: 'django', name: 'Django', minVersion: '5.2', command: 'django-admin --version' },
    ],
  },
  {
    id: 'nextjs',
    name: 'Next.js',
    version: '16',
    description: 'Full-stack React with the App Router, server components, and built-in routing.',
    category: 'fullstack',
    language: 'TypeScript',
    logo: 'generic',
    recommended: false,
    requirements: [
      { id: 'node', name: 'Node.js', minVersion: '20.9', command: 'node --version' },
      { id: 'npm', name: 'npm', minVersion: '10', command: 'npm --version' },
    ],
  },
  {
    id: 'vue',
    name: 'Vue.js',
    version: '3.5',
    description: 'Progressive TypeScript framework with single-file components and Vite.',
    category: 'frontend',
    language: 'TypeScript',
    logo: 'generic',
    recommended: false,
    requirements: [
      { id: 'node', name: 'Node.js', minVersion: '20.19', command: 'node --version' },
      { id: 'npm', name: 'npm', minVersion: '10', command: 'npm --version' },
    ],
  },
];

const logoByFrameworkId: Readonly<Record<string, FrameworkLogo>> = {
  'spring-boot': 'spring',
  nestjs: 'nest',
  react: 'react',
  angular: 'angular',
};

export function toFrameworkOption(manifest: FrameworkManifest): FrameworkOption {
  return {
    id: manifest.id,
    name: manifest.name,
    version: manifest.recommendedVersion,
    description: manifest.description,
    category: manifest.category,
    language: manifest.language,
    logo: logoByFrameworkId[manifest.id] ?? 'generic',
    recommended: false,
    requirements: manifest.requirements.map((requirement) => ({
      id: requirement.id,
      name: requirement.name,
      minVersion: requirement.minVersion,
      command: requirement.checkCommand,
    })),
  };
}

export interface AgentOption {
  id: string;
  name: string;
  description: string;
  provider: string;
  skills: number;
  recommended: boolean;
  fileHint: string;
}

export const AGENTS: readonly AgentOption[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    description: 'Writes CLAUDE.md and project skills for Claude Code sessions.',
    provider: 'Anthropic',
    skills: 4,
    recommended: true,
    fileHint: 'CLAUDE.md · .claude/skills/',
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    description: 'Writes AGENTS.md and project skills under .opencode.',
    provider: 'OpenCode',
    skills: 4,
    recommended: false,
    fileHint: 'AGENTS.md · .opencode/skills/',
  },
  {
    id: 'qoder',
    name: 'Qoder',
    description: 'Writes AGENTS.md and reusable rules under .qoder.',
    provider: 'Qoder',
    skills: 4,
    recommended: false,
    fileHint: 'AGENTS.md · .qoder/rules/',
  },
];

export type Language = 'en' | 'es' | 'fr' | 'de' | 'ja';

export interface LanguageOption {
  id: Language;
  label: string;
  shortLabel: string;
}

export const LANGUAGES: readonly LanguageOption[] = [
  { id: 'en', label: 'English (US)', shortLabel: 'EN' },
  { id: 'es', label: 'Español', shortLabel: 'ES' },
  { id: 'fr', label: 'Français', shortLabel: 'FR' },
  { id: 'de', label: 'Deutsch', shortLabel: 'DE' },
  { id: 'ja', label: '日本語', shortLabel: 'JA' },
];
