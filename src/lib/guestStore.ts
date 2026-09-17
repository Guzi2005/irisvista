export type GuestDraft = {
  id: string;
  title: string;
  image: string;
  description?: string;
  createdAt: number;
};

const drafts: GuestDraft[] = [];
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeGuestDrafts(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getGuestDrafts(): GuestDraft[] {
  return drafts;
}

export function saveGuestDraft(draft: Omit<GuestDraft, 'id' | 'createdAt'> & { id?: string }) {
  const item: GuestDraft = {
    id: draft.id || `guest-${Date.now()}`,
    title: draft.title,
    image: draft.image,
    description: draft.description,
    createdAt: Date.now(),
  };
  const idx = drafts.findIndex((d) => d.id === item.id);
  if (idx >= 0) drafts.splice(idx, 1);
  drafts.unshift(item);
  if (drafts.length > 12) drafts.pop();
  notify();
  return item;
}

export function clearGuestDrafts() {
  drafts.splice(0, drafts.length);
  notify();
}

export function isGuestUser(user: unknown) {
  return !user;
}
