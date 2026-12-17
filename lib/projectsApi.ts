export interface ProjectItem { id: string; title: string; date: string; width: number; height: number; sheets: number; updated: number; thumb: string }

const q = (dir: string, extra: Record<string, string> = {}) => new URLSearchParams({ dir, ...extra }).toString();

export async function listProjects(dir: string): Promise<{ dir: string; items: ProjectItem[] }> {
  const r = await fetch(`/api/projects?${q(dir)}`, { cache: 'no-store' });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? 'Could not read the folder');
  return j;
}
export async function saveToFolder(dir: string, id: string, project: string, thumb: string, meta: Omit<ProjectItem, 'id' | 'updated' | 'thumb'>): Promise<string> {
  const r = await fetch('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dir, id, project, thumb, meta }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? 'Could not save');
  return j.dir as string;
}
export async function loadFromFolder(dir: string, id: string): Promise<string> {
  const r = await fetch(`/api/projects?${q(dir, { id })}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not open that project');
  return r.text();
}
export async function deleteFromFolder(dir: string, id: string): Promise<void> {
  await fetch(`/api/projects?${q(dir, { id })}`, { method: 'DELETE' });
}
