import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import type { FrameworkManifest, SkillSummary } from '@shared/types';
import { SETUP_STEPS } from '@renderer/lib/setup-steps';
import { useWorkspaceStore } from '@renderer/store/workspace-store';
import { cn } from '@renderer/lib/cn';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Input,
  Modal,
  Skeleton,
  Toast,
  type ToastTone,
} from '@renderer/components/ui';
import { PageHeader } from '@renderer/components/layout/PageHeader';

interface SkillLibraryState {
  skills: SkillSummary[];
  frameworks: FrameworkManifest[];
}

interface Notice {
  tone: ToastTone;
  title: string;
  description?: string;
}

type EditorMode = 'create' | 'edit';

interface EditorState {
  mode: EditorMode;
  skill: SkillSummary | null;
  name: string;
  description: string;
  frameworkId: string;
  content: string;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const EMPTY_CONTENT_PLACEHOLDER = `# Instructions

- Describe how the agent should apply this skill.
- Add the project conventions the agent must follow.`;

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  return message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
}

function skillKey(skill: SkillSummary): string {
  return `${skill.source}:${skill.frameworkId}:${skill.id}`;
}

function editorTitle(mode: EditorMode): string {
  return mode === 'create' ? 'Add custom skill' : 'Edit custom skill';
}

function SkillSourceBadge({ source }: { source: SkillSummary['source'] }) {
  return (
    <Badge variant={source === 'custom' ? 'accent' : 'neutral'}>
      {source === 'custom' ? 'Custom' : 'Catalog'}
    </Badge>
  );
}

function EnableSwitch({
  skill,
  pending,
  onToggle,
}: {
  skill: SkillSummary;
  pending: boolean;
  onToggle: (skill: SkillSummary, enabled: boolean) => void;
}) {
  const id = `enable-${skill.source}-${skill.frameworkId}-${skill.id}`;

  return (
    <label htmlFor={id} className={cn('inline-flex items-center', pending && 'opacity-60')}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={skill.enabled}
        disabled={pending}
        aria-label={`Enable ${skill.name}`}
        onChange={(event) => onToggle(skill, event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-line-strong p-0.5 transition-colors duration-120 peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background disabled:cursor-not-allowed"
      >
        <span
          className={cn(
            'h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-120',
            skill.enabled ? 'translate-x-4' : 'translate-x-0',
          )}
        />
      </span>
    </label>
  );
}

function SkillActionButton({
  label,
  icon: Icon,
  danger = false,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        'focus-ring inline-flex h-8 w-8 items-center justify-center rounded-btn text-muted transition-colors duration-120 hover:bg-surface-muted',
        danger ? 'hover:text-danger-strong' : 'hover:text-foreground',
      )}
    >
      <Icon size={15} aria-hidden="true" />
    </button>
  );
}

export function SkillsPage() {
  const api = window.agentForge ?? null;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedFramework = useWorkspaceStore((state) => state.selectedFramework);
  const completedSteps = useWorkspaceStore((state) => state.completedSteps);
  const resetWorkspace = useWorkspaceStore((state) => state.resetWorkspace);
  const workspaceFrameworkId = selectedFramework?.id ?? null;
  const setupComplete = searchParams.get('setup') === 'complete';
  const [library, setLibrary] = useState<SkillLibraryState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('all');
  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SkillSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (!api) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const [skills, frameworks] = await Promise.all([api.skills.list(), api.catalog.list()]);

        if (!cancelled) {
          setLibrary({ skills, frameworks });
          setLoadError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(errorMessage(error));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [api, loadVersion]);

  const skills = library?.skills ?? null;
  const frameworks = library?.frameworks ?? [];
  const tags = skills
    ? [...new Set(skills.flatMap((skill) => skill.tags))].sort((left, right) =>
        left.localeCompare(right),
      )
    : [];
  const activeTag = tag !== 'all' && !tags.includes(tag) ? 'all' : tag;
  const normalizedQuery = query.trim().toLowerCase();
  const visibleSkills =
    skills?.filter((skill) => {
      const matchesTag = activeTag === 'all' || skill.tags.includes(activeTag);
      const haystack =
        `${skill.name} ${skill.description} ${skill.frameworkName} ${skill.tags.join(' ')}`.toLowerCase();

      return matchesTag && (normalizedQuery.length === 0 || haystack.includes(normalizedQuery));
    }) ?? [];
  const loading = Boolean(api) && skills === null && loadError === null;
  const defaultFrameworkId =
    workspaceFrameworkId && frameworks.some((framework) => framework.id === workspaceFrameworkId)
      ? workspaceFrameworkId
      : (frameworks[0]?.id ?? '');

  const retry = (): void => {
    setLibrary(null);
    setLoadError(null);
    setLoadVersion((version) => version + 1);
  };

  const replaceSkill = (updated: SkillSummary): void => {
    setLibrary((current) => {
      if (!current) {
        return current;
      }

      const exists = current.skills.some(
        (skill) =>
          skill.source === updated.source &&
          skill.frameworkId === updated.frameworkId &&
          skill.id === updated.id,
      );

      return {
        ...current,
        skills: exists
          ? current.skills.map((skill) =>
              skill.source === updated.source &&
              skill.frameworkId === updated.frameworkId &&
              skill.id === updated.id
                ? updated
                : skill,
            )
          : [...current.skills, updated],
      };
    });
  };

  const toggleSkill = (skill: SkillSummary, enabled: boolean): void => {
    if (!api) {
      return;
    }

    const key = skillKey(skill);
    setPendingKeys((current) => ({ ...current, [key]: true }));

    void (async () => {
      try {
        const updated = await api.skills.setEnabled(
          skill.frameworkId,
          skill.id,
          skill.source,
          enabled,
        );
        replaceSkill(updated);
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to update the skill',
          description: errorMessage(error),
        });
      } finally {
        setPendingKeys((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
      }
    })();
  };

  const openCreate = (): void => {
    setEditor({
      mode: 'create',
      skill: null,
      name: '',
      description: '',
      frameworkId: defaultFrameworkId,
      content: '',
      loading: false,
      saving: false,
      error: null,
    });
  };

  const openEdit = (skill: SkillSummary): void => {
    if (!api) {
      return;
    }

    setEditor({
      mode: 'edit',
      skill,
      name: skill.name,
      description: skill.description,
      frameworkId: skill.frameworkId,
      content: '',
      loading: true,
      saving: false,
      error: null,
    });

    void (async () => {
      try {
        const detail = await api.skills.get(skill.frameworkId, skill.id);
        setEditor((current) => {
          if (
            !current ||
            current.mode !== 'edit' ||
            current.skill?.id !== skill.id ||
            current.skill.frameworkId !== skill.frameworkId
          ) {
            return current;
          }

          if (!detail) {
            return { ...current, loading: false, error: 'This custom skill was not found.' };
          }

          return {
            ...current,
            name: detail.name,
            description: detail.description,
            frameworkId: detail.frameworkId,
            content: detail.content,
            loading: false,
          };
        });
      } catch (error) {
        setEditor((current) =>
          current && current.skill?.id === skill.id
            ? { ...current, loading: false, error: errorMessage(error) }
            : current,
        );
      }
    })();
  };

  const closeEditor = (): void => {
    if (editor?.saving) {
      return;
    }

    setEditor(null);
  };

  const updateEditor = (patch: Partial<EditorState>): void => {
    setEditor((current) => (current ? { ...current, ...patch } : current));
  };

  const saveEditor = (): void => {
    if (!api || !editor || editor.loading || editor.saving) {
      return;
    }

    const name = editor.name.trim();
    const description = editor.description.trim();
    const content = editor.content.trim();
    const frameworkId = editor.frameworkId;

    if (name.length === 0 || description.length === 0 || content.length === 0 || !frameworkId) {
      updateEditor({
        error: 'Name, description, framework, and Markdown instructions are required.',
      });
      return;
    }

    const mode = editor.mode;
    const original = editor.skill;
    setEditor({ ...editor, saving: true, error: null });

    void (async () => {
      try {
        const saved =
          mode === 'create'
            ? await api.skills.create({ frameworkId, name, description, content })
            : await api.skills.update({
                id: original?.id ?? '',
                originalFrameworkId: original?.frameworkId ?? frameworkId,
                frameworkId,
                name,
                description,
                content,
              });

        if (mode === 'edit' && original) {
          setLibrary((current) =>
            current
              ? {
                  ...current,
                  skills: current.skills.map((skill) =>
                    skill.source === 'custom' &&
                    skill.id === original.id &&
                    skill.frameworkId === original.frameworkId
                      ? saved
                      : skill,
                  ),
                }
              : current,
          );
        } else {
          replaceSkill(saved);
        }

        setEditor(null);
        setNotice({
          tone: 'success',
          title: mode === 'create' ? 'Custom skill created' : 'Custom skill updated',
          description: `${saved.name} is ${saved.enabled ? 'enabled' : 'disabled'} for ${saved.frameworkName}.`,
        });
      } catch (error) {
        setEditor((current) =>
          current ? { ...current, saving: false, error: errorMessage(error) } : current,
        );
      }
    })();
  };

  const confirmDelete = (): void => {
    if (!api || !deleteTarget) {
      return;
    }

    const target = deleteTarget;
    setDeleting(true);

    void (async () => {
      try {
        const removed = await api.skills.remove(target.frameworkId, target.id);

        if (removed) {
          setLibrary((current) =>
            current
              ? {
                  ...current,
                  skills: current.skills.filter(
                    (skill) =>
                      !(
                        skill.source === 'custom' &&
                        skill.id === target.id &&
                        skill.frameworkId === target.frameworkId
                      ),
                  ),
                }
              : current,
          );
          setNotice({
            tone: 'success',
            title: 'Custom skill deleted',
            description: `${target.name} was removed from ${target.frameworkName}.`,
          });
        }

        setDeleteTarget(null);
      } catch (error) {
        setNotice({
          tone: 'danger',
          title: 'Unable to delete the skill',
          description: errorMessage(error),
        });
      } finally {
        setDeleting(false);
      }
    })();
  };

  const dismissSetupComplete = (): void => {
    const next = new URLSearchParams(searchParams);
    next.delete('setup');
    setSearchParams(next, { replace: true });
  };

  const startAnotherSetup = (): void => {
    resetWorkspace();
    navigate('/framework');
  };

  return (
    <>
      <PageHeader
        title="Skills library"
        description="Manage reusable Markdown skill definitions injected into Claude Code, OpenCode, and Qoder workspaces."
        actions={skills ? <Badge variant="neutral">{skills.length} skills</Badge> : undefined}
      />

      {setupComplete ? (
        <Card className="border-success bg-success-tint p-5" role="status">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
              <div className="flex min-w-0 flex-col gap-1">
                <h2 className="text-headline-sm text-success-strong">Setup complete</h2>
                <p className="text-body-sm text-success-strong">
                  {selectedFramework
                    ? `${selectedFramework.name} ${selectedFramework.version} is configured for this workspace.`
                    : 'AgentForge finished configuring this workspace.'}{' '}
                  Review the skills below to complete your agent setup.
                </p>
                <p className="text-body-sm text-success-strong">
                  {completedSteps.length} of {SETUP_STEPS.length} setup steps completed.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={startAnotherSetup}>
                Start another setup
              </Button>
              <Button variant="ghost" onClick={dismissSetupComplete}>
                Done
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            leadingIcon={<Search size={15} />}
            placeholder="Search skills"
            aria-label="Search skills"
            containerClassName="w-full sm:w-72"
          />
          <label className="flex flex-col gap-1.5">
            <span className="sr-only">Filter by tag</span>
            <select
              value={activeTag}
              onChange={(event) => setTag(event.target.value)}
              aria-label="Filter by tag"
              className="h-9 rounded-btn border border-line bg-surface px-3 text-body-sm text-foreground shadow-card transition-colors duration-120 hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="all">All tags</option>
              {tags.map((tagName) => (
                <option key={tagName} value={tagName}>
                  {tagName}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Button
          leadingIcon={<Plus size={15} />}
          onClick={openCreate}
          disabled={!api || frameworks.length === 0}
        >
          Add custom skill
        </Button>
      </div>

      {!api ? (
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Skills are unavailable"
          description="The AgentForge desktop bridge is unavailable. Restart the app and try again."
        />
      ) : loading ? (
        <div className="flex flex-col gap-2" aria-label="Loading skills">
          <Skeleton className="h-14 w-full rounded" />
          <Skeleton className="h-14 w-full rounded" />
          <Skeleton className="h-14 w-full rounded" />
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded border border-line bg-surface p-5 shadow-card"
        >
          <p className="text-body-sm text-danger-strong">{loadError}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            Retry
          </Button>
        </div>
      ) : visibleSkills.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={20} />}
          title={skills && skills.length > 0 ? 'No skills match those filters' : 'No skills yet'}
          description={
            skills && skills.length > 0
              ? 'Try a different search term or tag, or create a custom skill.'
              : 'Catalog skills will appear here. Add a custom skill to reuse your own project guidance.'
          }
          action={
            skills && skills.length > 0 ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery('');
                  setTag('all');
                }}
              >
                Reset filters
              </Button>
            ) : (
              <Button leadingIcon={<Plus size={15} />} onClick={openCreate}>
                Add custom skill
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto rounded border border-line bg-surface shadow-card">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <caption className="sr-only">Framework skills</caption>
            <thead className="border-b border-line bg-surface-muted">
              <tr>
                {['Skill', 'Framework', 'Tags', 'Enabled', 'Actions'].map((heading) => (
                  <th
                    key={heading}
                    scope="col"
                    className="px-4 py-3 text-label-sm uppercase tracking-[0.08em] text-muted"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleSkills.map((skill) => {
                const pending = Boolean(pendingKeys[skillKey(skill)]);

                return (
                  <tr
                    key={skillKey(skill)}
                    className="border-b border-line last:border-b-0 hover:bg-background"
                  >
                    <td className="px-4 py-3.5">
                      <span className="block font-mono text-mono-md text-foreground">
                        {skill.name}
                      </span>
                      <span className="mt-0.5 block max-w-md text-body-sm text-muted">
                        {skill.description}
                      </span>
                      <span className="mt-1.5 inline-flex">
                        <SkillSourceBadge source={skill.source} />
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant="neutral">{skill.frameworkName}</Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="flex flex-wrap gap-1">
                        {skill.tags.map((tagName) => (
                          <Badge key={tagName} variant="accent">
                            {tagName}
                          </Badge>
                        ))}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <EnableSwitch skill={skill} pending={pending} onToggle={toggleSkill} />
                    </td>
                    <td className="px-4 py-3.5">
                      {skill.source === 'custom' ? (
                        <span className="flex items-center justify-end gap-1">
                          <SkillActionButton
                            label={`Edit ${skill.name}`}
                            icon={Pencil}
                            onClick={() => openEdit(skill)}
                          />
                          <SkillActionButton
                            label={`Delete ${skill.name}`}
                            icon={Trash2}
                            danger
                            onClick={() => setDeleteTarget(skill)}
                          />
                        </span>
                      ) : (
                        <span className="block text-right text-body-sm text-muted">Read-only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={editor !== null}
        onClose={closeEditor}
        title={editor ? editorTitle(editor.mode) : 'Custom skill'}
        description={
          editor?.mode === 'edit' && editor.skill
            ? `Editing ${editor.skill.name} for ${editor.skill.frameworkName}.`
            : 'Skills are stored in the AgentForge data folder as SKILL.md files.'
        }
        footer={
          <>
            <Button variant="secondary" disabled={editor?.saving} onClick={closeEditor}>
              Cancel
            </Button>
            <Button
              loading={editor?.saving}
              disabled={!editor || editor.loading}
              onClick={saveEditor}
            >
              Save skill
            </Button>
          </>
        }
      >
        {editor ? (
          editor.loading ? (
            <div className="flex flex-col gap-3" aria-label="Loading skill">
              <Skeleton className="h-9 w-full rounded" />
              <Skeleton className="h-9 w-full rounded" />
              <Skeleton className="h-[280px] w-full rounded" />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {editor.error ? (
                <p role="alert" className="text-body-sm text-danger-strong">
                  {editor.error}
                </p>
              ) : null}

              <Input
                label="Skill name"
                value={editor.name}
                maxLength={80}
                placeholder="react-component-review"
                onChange={(event) => updateEditor({ name: event.target.value })}
                disabled={editor.saving}
              />
              <Input
                label="Description"
                value={editor.description}
                maxLength={500}
                placeholder="Short summary of when the agent should apply this skill."
                onChange={(event) => updateEditor({ description: event.target.value })}
                disabled={editor.saving}
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="skill-framework" className="text-label-md text-foreground">
                  Framework
                </label>
                <select
                  id="skill-framework"
                  value={editor.frameworkId}
                  onChange={(event) => updateEditor({ frameworkId: event.target.value })}
                  disabled={editor.saving}
                  className="h-9 w-full rounded-btn border border-line bg-surface px-3 text-body-sm text-foreground shadow-card transition-colors duration-120 hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted"
                >
                  {frameworks.map((framework) => (
                    <option key={framework.id} value={framework.id}>
                      {framework.name}
                    </option>
                  ))}
                </select>
                <p className="text-body-sm text-muted">
                  The skill appears in the generator and Skills library for this framework.
                </p>
              </div>

              <div className="flex flex-1 flex-col gap-1.5">
                <label htmlFor="skill-content" className="text-label-md text-foreground">
                  Skill instructions (Markdown)
                </label>
                <textarea
                  id="skill-content"
                  value={editor.content}
                  rows={12}
                  placeholder={EMPTY_CONTENT_PLACEHOLDER}
                  onChange={(event) => updateEditor({ content: event.target.value })}
                  disabled={editor.saving}
                  spellCheck={false}
                  className="min-h-[240px] w-full resize-y rounded border border-line bg-surface p-3 font-mono text-mono-md leading-relaxed text-foreground shadow-card transition-colors duration-120 placeholder:text-muted hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:bg-surface-muted"
                />
                <p className="text-body-sm text-muted">
                  The name and description frontmatter is generated automatically.
                </p>
              </div>
            </div>
          )
        ) : null}
      </Drawer>

      <Modal
        open={deleteTarget !== null}
        onClose={() => (deleting ? undefined : setDeleteTarget(null))}
        title="Delete custom skill"
        description="This removes the SKILL.md file and its index entry. Catalog skills are never deleted."
        size="sm"
        footer={
          <>
            <Button variant="secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              Delete skill
            </Button>
          </>
        }
      >
        {deleteTarget ? (
          <p className="text-body-sm text-foreground">
            Delete <span className="font-mono text-mono-sm">{deleteTarget.name}</span> from{' '}
            {deleteTarget.frameworkName}? This cannot be undone.
          </p>
        ) : null}
      </Modal>

      {notice ? (
        <Toast
          tone={notice.tone}
          title={notice.title}
          description={notice.description}
          onClose={() => setNotice(null)}
        />
      ) : null}
    </>
  );
}
