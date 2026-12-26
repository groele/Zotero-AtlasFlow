/** Shared between the Zotero host and the editor. No UI or provider dependencies. */
export const AI_READING_MODES = ['abstract', 'key-sections', 'full', 'introduction', 'conclusion'] as const;
export const researchGoals = ['all', 'abstract', 'methods', 'results', 'discussion', 'conclusion'] as const;
export const researchDepths = ['quick', 'standard', 'deep'] as const;
export const researchSources = ['abstract', 'pdf', 'notes', 'highlights', 'comments'] as const;

export type ReadingMode = typeof AI_READING_MODES[number];
export type Focus = typeof researchGoals[number];
export type ResearchSources = Record<typeof researchSources[number], boolean>;

export function selectedResearchSources(requested: Partial<ResearchSources> | undefined,
  characters: Partial<Record<keyof ResearchSources, number>>): ResearchSources {
  const enabled = (key: keyof ResearchSources) => (characters[key] || 0) > 0 &&
    (requested == null ? key === 'abstract' || key === 'pdf' : requested[key] === true);
  return { abstract: enabled('abstract'), pdf: enabled('pdf'), notes: enabled('notes'),
    highlights: enabled('highlights'), comments: enabled('comments') };
}

interface PreparedText {
  abstract: string;
  pdfText: string;
  notes: {text:string}[];
  annotations: {text:string; comment:string}[];
}

export function researchCharacters({abstract, pdfText, notes, annotations}: PreparedText) {
  return {
    abstract: abstract.length, pdf: pdfText.length,
    notes: notes.reduce((sum, entry) => sum + entry.text.length, 0),
    highlights: annotations.reduce((sum, entry) => sum + entry.text.length, 0),
    comments: annotations.reduce((sum, entry) => sum + entry.comment.length, 0),
  };
}

/** Validate against text actually selected. Section mode alone is insufficient. */
export function researchFocusIssue(focus: Focus, mode: ReadingMode | undefined,
  pdf: boolean, abstract: boolean, missing: readonly string[] = []) {
  switch (focus) {
    case 'abstract': return abstract ? '' : 'need-abstract';
    case 'methods':
    case 'results':
    case 'discussion': return mode === 'full' && pdf ? '' : 'need-full';
    case 'conclusion': return pdf && (mode === 'full' ||
      ((mode === 'key-sections' || mode === 'conclusion') && !missing.includes('conclusion'))) ? '' : 'need-conclusion';
    case 'all': return '';
    default: return 'invalid-focus';
  }
}
