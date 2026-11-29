import type {
  Placement,
  StepDefaults,
  TourConfig,
  TourMedia,
  TourStep,
  TourTarget,
} from './types';

export const stepDefaultKeys = [
  'placement',
  'padding',
  'radius',
  'animation',
  'backdropClick',
  'missingTarget',
  'waitForTargetMs',
  'allowInteraction',
  'overlap',
  'draggable',
  'floating',
  'floatingPosition',
] as const;

export const blankStep = (index = 1): TourStep => ({
  id: `step-${index}`,
  title: 'New step',
  body: 'Describe this part of the interface.',
});

export const blankTour = (): TourConfig => ({
  id: 'new-tour',
  version: 1,
  mode: 'tour',
  steps: [blankStep()],
});

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function normalizeTour(input: unknown): TourConfig {
  const source = (input ?? {}) as Partial<TourConfig>;
  const steps = Array.isArray(source.steps) && source.steps.length ? source.steps : [blankStep()];
  return {
    id: typeof source.id === 'string' ? source.id : 'new-tour',
    version: typeof source.version === 'number' ? source.version : 1,
    mode: source.mode === 'coach' || source.mode === 'beacons' ? source.mode : 'tour',
    ...(typeof source.route === 'string' && source.route ? { route: source.route } : {}),
    ...(source.locale === 'en' || source.locale === 'ru' ? { locale: source.locale } : {}),
    ...(source.defaults ? { defaults: { ...source.defaults } } : {}),
    ...(source.labels ? { labels: { ...source.labels } } : {}),
    steps: steps.map((step, index) => ({
      ...step,
      id: typeof step.id === 'string' && step.id ? step.id : `step-${index + 1}`,
      title: typeof step.title === 'string' ? step.title : '',
      body: typeof step.body === 'string' ? step.body : '',
    })),
  };
}

export function validateTour(tour: TourConfig): string[] {
  const errors: string[] = [];
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(tour.id)) errors.push('Tour id must match [a-zA-Z0-9][a-zA-Z0-9._-]*.');
  if (!Number.isInteger(tour.version) || tour.version < 1) errors.push('Version must be a positive integer.');
  if (!tour.steps.length) errors.push('A tour needs at least one step.');
  const ids = new Set<string>();
  for (const [index, step] of tour.steps.entries()) {
    if (!step.id) errors.push(`Step ${index + 1}: id is required.`);
    else if (ids.has(step.id)) errors.push(`Step ${index + 1}: duplicate id "${step.id}".`);
    ids.add(step.id);
    if (step.target && step.targets) errors.push(`Step "${step.id}": use target or targets, not both.`);
    if (step.targets) {
      if (step.targets.some((target) => !target.selector.trim())) errors.push(`Step "${step.id}": every target needs a selector.`);
      if (step.targets.filter((target) => target.primary).length > 1) errors.push(`Step "${step.id}": only one target can be primary.`);
    }
    if (step.since !== undefined && (!Number.isInteger(step.since) || step.since < 1)) errors.push(`Step "${step.id}": since must be a positive integer.`);
    if (step.waitForTargetMs !== undefined && (!Number.isFinite(step.waitForTargetMs) || step.waitForTargetMs < 0)) errors.push(`Step "${step.id}": waitForTargetMs must be 0 or greater.`);
    if (step.padding !== undefined && (!Number.isFinite(step.padding) || step.padding < 0)) errors.push(`Step "${step.id}": padding must be 0 or greater.`);
    const media = step.media;
    if (media) {
      if (!media.src || !/^(https:\/\/|http:\/\/|\/(?!\/))/.test(media.src)) errors.push(`Step "${step.id}": media src must be HTTP(S) or an absolute path.`);
      if (media.aspectRatio && !/^\d+(\.\d+)?\/\d+(\.\d+)?$/.test(media.aspectRatio)) errors.push(`Step "${step.id}": aspect ratio must look like 16/9.`);
    }
  }
  return errors;
}

export function placementOptions(): Placement[] {
  return ['auto', 'top', 'bottom', 'left', 'right', 'center'];
}

export function targetFromSelector(selector: string, primary = true): TourTarget {
  return { selector, ...(primary ? { primary: true } : {}) };
}

export function setStepField<K extends keyof TourStep>(step: TourStep, key: K, value: TourStep[K] | undefined): TourStep {
  const next = { ...step };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

export function setDefaultsField<K extends keyof StepDefaults>(defaults: StepDefaults, key: K, value: StepDefaults[K] | undefined): StepDefaults {
  const next = { ...defaults };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

export function defaultMedia(): TourMedia {
  return { type: 'image', src: '/guide-preview.svg', alt: '', aspectRatio: '16/9' };
}

export function fallbackStepId(tour: TourConfig): string {
  let index = tour.steps.length + 1;
  const ids = new Set(tour.steps.map((step) => step.id));
  while (ids.has(`step-${index}`)) index++;
  return `step-${index}`;
}
