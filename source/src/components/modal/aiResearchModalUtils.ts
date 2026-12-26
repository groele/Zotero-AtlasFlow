import { researchFocusIssue } from '../../../../src/common/researchScope';
export { AI_READING_MODES as scopes, researchGoals as goals, researchDepths as intensities } from '../../../../src/common/researchScope';
import { msg } from '../../services/projects/messages';
export const text = (key:string) => msg('ai-' + key);
import type {
  ResearchAppearance, ResearchInputPreview, ResearchProgress, ResearchSourceSelection,
  ResearchModelSelection, ResearchAnalysisIntensity, ResearchReadingMode, ResearchFocus,
} from '../../services/zotero/researchAnalysis';

export type AIResearchStage = 'preparing' | 'ready' | 'running' | 'saving' | 'save-error' | 'error';

export interface AIResearchModalProps {
  appearance: ResearchAppearance;
  isOpen: boolean;
  stage: AIResearchStage;
  preview: ResearchInputPreview | null;
  progress: ResearchProgress | null;
  error: string;
  onStart: (mode: ResearchAnalysisIntensity, sources: ResearchSourceSelection, model: ResearchModelSelection) => void;
  onRetry: (mode: ResearchAnalysisIntensity, sources: ResearchSourceSelection, model: ResearchModelSelection) => void;
  onCancel: () => void;
  onClose: () => void;
  onRefresh: (readingMode?: ResearchReadingMode, abstractSelection?: { preparedId: string; text: string }) => void;
  onSettings: () => void;
}

export const getProgressPercent = (progress: ResearchProgress | null): number | null =>
  progress && Number.isFinite(progress.total) && Number.isFinite(progress.completed) && progress.total > 0
    ? Math.min(100, Math.max(0, Math.round((progress.completed / progress.total) * 100)))
    : null;

export const getLiveStatus = (stage: AIResearchStage, progress: ResearchProgress | null, error: string): string =>
  stage === 'running' ? progress?.phase || text('running') :
  stage === 'error' ? error || text('error') : text(stage === 'preparing' ? 'loading' : stage);

export function focusUnavailableReason(focus: ResearchFocus, readingMode: ResearchReadingMode | undefined,
  pdf: boolean, abstract: boolean, missing?: string[]) {
  const issue = researchFocusIssue(focus, readingMode, pdf, abstract, missing);
  return issue ? text(issue) : '';
}
