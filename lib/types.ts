export type Placement = 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'center';
export type FloatingPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
export type Animation = 'morph' | 'fade' | 'none';
export type MissingTarget = 'skip' | 'center' | 'error';
export type BackdropClick = 'ignore' | 'close';
export type Overlap = 'avoid' | 'allow';

export interface TourTarget {
  selector: string;
  primary?: boolean;
  padding?: number;
  radius?: number | 'auto';
}

export interface TourMedia {
  type: 'image' | 'video';
  src: string;
  alt?: string;
  aspectRatio?: string;
  controls?: boolean;
}

export interface TourLabels {
  next?: string;
  prev?: string;
  skip?: string;
  done?: string;
}

export interface StepDefaults {
  placement?: Placement;
  padding?: number;
  radius?: number | 'auto';
  animation?: Animation;
  backdropClick?: BackdropClick;
  missingTarget?: MissingTarget;
  waitForTargetMs?: number;
  allowInteraction?: boolean;
  overlap?: Overlap;
  draggable?: boolean;
  floating?: boolean;
  floatingPosition?: FloatingPosition;
}

export interface TourStep extends StepDefaults {
  id: string;
  since?: number;
  when?: Record<string, string | boolean | Array<string | boolean>>;
  target?: string;
  targets?: TourTarget[];
  title: string;
  body: string;
  media?: TourMedia;
}

export interface TourConfig {
  id: string;
  version: number;
  mode: 'tour' | 'coach' | 'beacons';
  route?: string;
  locale?: 'en' | 'ru';
  defaults?: StepDefaults;
  labels?: TourLabels;
  steps: TourStep[];
}

export interface BridgeTour {
  id: string;
  version: number;
  config: TourConfig;
}

export interface BridgeState {
  activeTourId: string | null;
  stepIndex: number;
  isRunning: boolean;
}

export interface BridgeMetadata {
  contextSchema: Array<{ key: string; label?: string; values?: string[] }>;
  currentContext: Record<string, string | boolean>;
  registeredActions: string[];
  registeredIcons: string[];
}

export interface BridgeSnapshot {
  protocolVersion: number;
  coreVersion: string;
  tours: BridgeTour[];
  state: BridgeState;
  metadata: BridgeMetadata;
}

export interface SelectorReport {
  selector: string;
  count: number;
  error?: boolean;
}

export interface PickedElement {
  cancelled?: boolean;
  selector?: string;
  kind?: 'stable' | 'testid' | 'id' | 'aria' | 'structural';
  tag?: string;
  text?: string;
  hasSvg?: boolean;
}
