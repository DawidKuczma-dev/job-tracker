import type { ApplicationStatus } from '../types/api';

export type DrawerHint = 'cv' | 'notes' | 'both';

export function getTransitionHint(
  from: ApplicationStatus,
  to: ApplicationStatus,
  fields?: { cvVersion?: string | null; notes?: string | null }
): DrawerHint | null {
  if (from === to) return null;

  const cvEmpty = !fields?.cvVersion?.trim();
  const notesEmpty = !fields?.notes?.trim();

  if (from === 'applied' && to === 'interview') {
    return notesEmpty ? 'notes' : null;
  }

  if ((from === 'saved' || from === 'offer') && to === 'interview') {
    if (cvEmpty && notesEmpty) return 'both';
    if (cvEmpty) return 'cv';
    if (notesEmpty) return 'notes';
    return null;
  }

  if ((from === 'saved' || from === 'offer') && to === 'applied') {
    return cvEmpty ? 'cv' : null;
  }

  return null;
}
