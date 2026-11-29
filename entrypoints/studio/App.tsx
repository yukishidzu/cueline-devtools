import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { browser } from 'wxt/browser';
import {
  clone,
  blankStep,
  blankTour,
  defaultMedia,
  fallbackStepId,
  normalizeTour,
  setDefaultsField,
  setStepField,
  validateTour,
} from '@/lib/draft';
import {
  goToTourStep,
  inspectSelectors,
  pickPageElement,
  previewTour,
  readBridge,
  stopTour,
} from '@/lib/bridge';
import { downloadText, parseTourText, serializeTour } from '@/lib/tour-file';
import type {
  Animation,
  BackdropClick,
  BridgeSnapshot,
  FloatingPosition,
  MissingTarget,
  Overlap,
  Placement,
  SelectorReport,
  StepDefaults,
  TourConfig,
  TourLabels,
  TourStep,
  TourTarget,
} from '@/lib/types';

type View = 'tour' | 'step';

const field = (label: string, child: ReactNode, hint?: string) => (
  <label className="field">
    <span>{label}</span>
    {child}
    {hint ? <small>{hint}</small> : null}
  </label>
);

const parseNumber = (value: string): number | undefined => value === '' ? undefined : Number(value);
const parseInteger = (value: string): number | undefined => value === '' ? undefined : Number.parseInt(value, 10);
const parseBoolean = (value: string): boolean | undefined => value === 'inherit' ? undefined : value === 'true';
const selectBoolean = (value: boolean | undefined) => value === undefined ? 'inherit' : String(value);

function tokenText(kind: string, value: string, variant?: string): string {
  if (kind === 'btn') return `{{btn:${value}${variant === 'primary' ? '|primary' : ''}}}`;
  if (kind === 'link') {
    const [label, href] = value.split('|');
    return `{{link:${label ?? 'Link'}|${href ?? '#'}}}`;
  }
  return `{{${kind}:${value}}}`;
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const tabId = Number(params.get('tab')) || null;
  const [tabUrl, setTabUrl] = useState('');
  const [snapshot, setSnapshot] = useState<BridgeSnapshot | null>(null);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [draft, setDraftState] = useState<TourConfig | null>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [view, setView] = useState<View>('step');
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('Loading…');
  const [reports, setReports] = useState<SelectorReport[]>([]);
  const [pickerBusy, setPickerBusy] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const errors = useMemo(() => draft ? validateTour(draft) : [], [draft]);
  const safeStep = draft ? Math.min(activeStep, draft.steps.length - 1) : 0;
  const step = draft?.steps[safeStep];

  const setDraft = (next: TourConfig) => {
    setDraftState(next);
    setDirty(true);
  };

  const loadTour = (tour: TourConfig, message = 'Tour loaded') => {
    setDraftState(clone(normalizeTour(tour)));
    setActiveStep(0);
    setDirty(false);
    setStatus(message);
  };

  const grantAccess = async () => {
    if (!tabUrl) return;
    try {
      const origin = new URL(tabUrl).origin;
      const granted = await browser.permissions.request({ origins: [`${origin}/*`] });
      setStatus(granted ? 'Page access granted' : 'Page access was not granted');
      if (granted) await refreshBridge();
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const refreshBridge = async () => {
    if (!tabId) return;
    try {
      const next = await readBridge(tabId);
      setSnapshot(next);
      setBridgeError(next ? null : 'No Cueline bridge on the target tab. Enable devtools: true.');
      if (!next) setStatus('Bridge not found');
      return next;
    } catch (cause) {
      setSnapshot(null);
      setBridgeError(cause instanceof Error ? cause.message : String(cause));
      setStatus('Bridge unavailable');
      return null;
    }
  };

  useEffect(() => {
    if (!tabId) {
      setStatus('Open Studio from the extension popup on a Cueline page.');
      return;
    }
    browser.tabs.get(tabId).then((tab) => setTabUrl(tab.url ?? '')).catch(() => undefined);
    const key = `studio:draft:${tabId}`;
    void browser.storage.local.get(key).then(async (stored) => {
      const saved = stored[key] as TourConfig | undefined;
      const bridge = await refreshBridge();
      if (saved) {
        setDraftState(normalizeTour(saved));
        setStatus('Restored saved draft');
      } else if (bridge?.tours[0]) {
        loadTour(bridge.tours[0].config, `Loaded ${bridge.tours[0].id}`);
      } else {
        setDraftState(blankTour());
        setStatus('New tour');
      }
    });
  }, [tabId]);

  useEffect(() => {
    if (!draft || !tabId) return;
    const key = `studio:draft:${tabId}`;
    const timer = window.setTimeout(() => {
      void browser.storage.local.set({ [key]: draft }).then(() => {
        setDirty(false);
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [draft, tabId]);

  useEffect(() => {
    if (!tabId) return;
    const timer = window.setInterval(() => {
      void readBridge(tabId).then((next) => {
        if (next) {
          setSnapshot(next);
          setBridgeError(null);
        }
      }).catch(() => undefined);
    }, 1200);
    return () => window.clearInterval(timer);
  }, [tabId]);

  const patchTour = (patch: Partial<TourConfig>) => {
    if (!draft) return;
    setDraft({ ...draft, ...patch });
  };

  const patchDefaults = (patch: Partial<StepDefaults>) => {
    if (!draft) return;
    const defaults = { ...(draft.defaults ?? {}), ...patch } as StepDefaults;
    for (const key of Object.keys(defaults) as Array<keyof StepDefaults>) {
      if (defaults[key] === undefined) delete defaults[key];
    }
    if (Object.keys(defaults).length) setDraft({ ...draft, defaults });
    else { const next = { ...draft }; delete next.defaults; setDraft(next); }
  };

  const patchLabels = (patch: Partial<TourLabels>) => {
    if (!draft) return;
    const labels = { ...(draft.labels ?? {}), ...patch };
    for (const key of Object.keys(labels) as Array<keyof TourLabels>) {
      if (!labels[key]) delete labels[key];
    }
    setDraft({ ...draft, labels });
  };

  const patchStep = (index: number, patch: Partial<TourStep>) => {
    if (!draft) return;
    setDraft({ ...draft, steps: draft.steps.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
  };

  const updateStepField = <K extends keyof TourStep>(key: K, value: TourStep[K] | undefined) => {
    if (!draft || !step) return;
    setDraft({ ...draft, steps: draft.steps.map((item, index) => index === safeStep ? setStepField(item, key, value) : item) });
  };

  const updateStepDefaults = <K extends keyof StepDefaults>(key: K, value: StepDefaults[K] | undefined) => {
    if (!draft || !step) return;
    const next = setDefaultsField(step as StepDefaults, key, value);
    patchStep(safeStep, next);
  };

  const targetMode = step?.targets ? 'multi' : step?.target ? 'single' : 'none';
  const setTargetMode = (mode: 'none' | 'single' | 'multi') => {
    if (!step) return;
    if (mode === 'none') {
      const next = { ...step };
      delete next.target;
      delete next.targets;
      patchStep(safeStep, next);
      return;
    }
    if (mode === 'single') {
      const selector = step.target ?? step.targets?.[0]?.selector ?? '';
      const next = { ...step, target: selector };
      delete next.targets;
      patchStep(safeStep, next);
      return;
    }
    const targets = step.targets ?? (step.target ? [{ selector: step.target, primary: true }] : [{ selector: '', primary: true }]);
    const next = { ...step, targets };
    delete next.target;
    patchStep(safeStep, next);
  };

  const setTargets = (targets: TourTarget[]) => patchStep(safeStep, { targets });

  const runPicker = async (onPick: (selector: string, kind?: string) => void) => {
    if (!tabId || pickerBusy) return;
    setPickerBusy(true);
    setStatus('Switch to the page tab and click an element…');
    const studioTab = await browser.tabs.getCurrent().catch(() => null);
    try {
      await browser.tabs.update(tabId, { active: true });
      const picked = await pickPageElement(tabId);
      if (!picked.cancelled && picked.selector) {
        onPick(picked.selector, picked.kind);
        setStatus(`Picked ${picked.kind} selector: ${picked.selector}`);
      } else {
        setStatus('Picker cancelled');
      }
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (studioTab?.id) await browser.tabs.update(studioTab.id, { active: true }).catch(() => undefined);
      setPickerBusy(false);
    }
  };

  const insertToken = (token: string, useSelection = false) => {
    if (!step) return;
    const textarea = bodyRef.current;
    const start = useSelection ? textarea?.selectionStart ?? step.body.length : step.body.length;
    const end = useSelection ? textarea?.selectionEnd ?? start : start;
    const nextBody = `${step.body.slice(0, start)}${token}${step.body.slice(end)}`;
    patchStep(safeStep, { body: nextBody });
    window.setTimeout(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + token.length, start + token.length);
    }, 30);
  };

  const tokenFromPicker = async (kind: 'icon-of' | 'el') => {
    await runPicker((selector) => insertToken(`{{${kind}:${selector}}}`));
  };

  const promptToken = (kind: 'btn' | 'kbd' | 'badge' | 'link' | 'icon') => {
    const label = window.prompt(kind === 'link' ? 'Link label (label|href)' : `${kind} value`);
    if (!label) return;
    insertToken(tokenText(kind, label), true);
  };

  const preview = async (fromStart = false) => {
    if (!tabId || !draft) return;
    await previewTour(tabId, draft, fromStart ? 0 : safeStep);
    await refreshBridge();
    await browser.tabs.update(tabId, { active: true }).catch(() => undefined);
    setStatus('Preview started on the page');
  };

  const stop = async () => {
    if (!tabId) return;
    await stopTour(tabId);
    await refreshBridge();
    setStatus('Preview stopped');
  };

  const move = async (direction: -1 | 1) => {
    if (!tabId || !snapshot) return;
    const next = Math.max(0, snapshot.state.stepIndex + direction);
    await goToTourStep(tabId, next);
    await refreshBridge();
  };

  const checkSelectors = async () => {
    if (!tabId || !draft) return;
    const selectors = draft.steps.flatMap((item) => [item.target, ...(item.targets ?? []).map((target) => target.selector)]).filter((value): value is string => Boolean(value));
    const result = await inspectSelectors(tabId, selectors);
    setReports(result);
    setStatus(`Checked ${result.length} selectors`);
  };

  const importFile = async (file: File) => {
    try {
      const tour = parseTourText(await file.text());
      loadTour(tour, `Imported ${file.name}`);
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const exportTour = (format: 'yaml' | 'json') => {
    if (!draft) return;
    downloadText(`${draft.id}.cueline.${format}`, serializeTour(draft, format), format === 'yaml' ? 'text/yaml' : 'application/json');
  };

  const addStep = () => {
    if (!draft) return;
    const next = blankStep(draft.steps.length + 1);
    next.id = fallbackStepId(draft);
    setDraft({ ...draft, steps: [...draft.steps, next] });
    setActiveStep(draft.steps.length);
  };

  const duplicateStep = () => {
    if (!draft || !step) return;
    const copy = clone(step);
    copy.id = `${step.id}-copy`;
    setDraft({ ...draft, steps: [...draft.steps.slice(0, safeStep + 1), copy, ...draft.steps.slice(safeStep + 1)] });
    setActiveStep(safeStep + 1);
  };

  const removeStep = () => {
    if (!draft || draft.steps.length <= 1) return;
    const steps = draft.steps.filter((_, index) => index !== safeStep);
    setDraft({ ...draft, steps });
    setActiveStep(Math.max(0, safeStep - 1));
  };

  const reorderStep = (direction: -1 | 1) => {
    if (!draft) return;
    const target = safeStep + direction;
    if (target < 0 || target >= draft.steps.length) return;
    const steps = [...draft.steps];
    [steps[safeStep], steps[target]] = [steps[target]!, steps[safeStep]!];
    setDraft({ ...draft, steps });
    setActiveStep(target);
  };

  const labels = draft?.labels ?? {};
  const defaults = draft?.defaults ?? {};

  if (!draft) {
    return <div className="studio-loading">{status}</div>;
  }

  return (
    <div className="studio">
      <header className="studio-top">
        <div className="studio-brand">
          <span className="studio-mark">C</span>
          <div>
            <strong>Cueline Studio</strong>
            <span>{tabUrl || 'No target tab'}</span>
          </div>
        </div>
        <div className="studio-top-actions">
          <span className={`bridge-pill ${snapshot ? 'is-online' : ''}`}>{snapshot ? `Bridge v${snapshot.protocolVersion}` : 'No bridge'}</span>
          <span className={`save-pill ${dirty ? 'is-dirty' : ''}`}>{dirty ? 'Saving…' : 'Saved'}</span>
          <button className="button ghost" onClick={() => importRef.current?.click()}>Import</button>
          <input ref={importRef} type="file" accept=".yaml,.yml,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ''; }} />
          <button className="button ghost" onClick={() => exportTour('yaml')}>YAML</button>
          <button className="button ghost" onClick={() => exportTour('json')}>JSON</button>
        </div>
      </header>

      <div className="studio-body">
        <aside className="studio-sidebar">
          <section className="panel">
            <div className="panel-head"><span>Tours on page</span><button className="mini" onClick={() => void refreshBridge()}>↻</button></div>
            {snapshot?.tours.length ? snapshot.tours.map((tour) => (
              <button key={tour.id} className="tour-row" onClick={() => loadTour(tour.config, `Loaded ${tour.id}`)}>
                <strong>{tour.id}</strong><span>v{tour.version} · {tour.config.steps?.length ?? 0} steps</span>
              </button>
            )) : <p className="muted">{bridgeError ?? 'No registered tours.'}</p>}
            <div className="row-buttons">
              <button className="mini" onClick={() => loadTour(blankTour(), 'New tour')}>+ New</button>
              {snapshot?.tours[0] ? <button className="mini" onClick={() => loadTour(snapshot.tours[0]!.config, 'Page tour reloaded')}>Reload page</button> : null}
            </div>
          </section>

          <section className="panel steps-panel">
            <div className="panel-head"><span>Steps</span><span className="count">{draft.steps.length}</span></div>
            <div className="step-list">
              {draft.steps.map((item, index) => (
                <button key={`${item.id}-${index}`} className={`step-row ${index === safeStep ? 'is-active' : ''}`} onClick={() => { setActiveStep(index); setView('step'); }}>
                  <span className="step-number">{String(index + 1).padStart(2, '0')}</span>
                  <span><strong>{item.id}</strong><small>{item.title || 'Untitled step'}</small></span>
                </button>
              ))}
            </div>
            <div className="row-buttons">
              <button className="mini" onClick={addStep}>+ Step</button>
              <button className="mini" onClick={duplicateStep}>Duplicate</button>
              <button className="mini" onClick={() => reorderStep(-1)}>↑</button>
              <button className="mini" onClick={() => reorderStep(1)}>↓</button>
              <button className="mini danger-text" onClick={removeStep}>Delete</button>
            </div>
          </section>
        </aside>

        <main className="studio-editor">
          <div className="editor-tabs">
            <button className={view === 'step' ? 'editor-tab is-active' : 'editor-tab'} onClick={() => setView('step')}>Step</button>
            <button className={view === 'tour' ? 'editor-tab is-active' : 'editor-tab'} onClick={() => setView('tour')}>Tour</button>
            <span className="editor-hint">{status}</span>
          </div>

          {view === 'tour' ? (
            <TourEditor
              draft={draft}
              labels={labels}
              defaults={defaults}
              onTour={patchTour}
              onLabels={patchLabels}
              onDefaults={patchDefaults}
            />
          ) : (
            <StepEditor
              step={step!}
              index={safeStep}
              bodyRef={bodyRef}
              targetMode={targetMode}
              onTargetMode={setTargetMode}
              onField={updateStepField}
              onDefaults={updateStepDefaults}
              onTargets={setTargets}
              onPick={(callback) => void runPicker(callback)}
              onPickerToken={(kind) => void tokenFromPicker(kind)}
              onPromptToken={promptToken}
              onInsertCode={() => insertToken('`code`', true)}
            />
          )}
        </main>

        <aside className="studio-inspector">
          <section className="panel preview-panel">
            <div className="panel-head"><span>Preview</span><span className={`dot ${snapshot?.state.isRunning ? 'dot-on' : ''}`} /></div>
            <div className="preview-state">
              <strong>{snapshot?.state.activeTourId || 'No active tour'}</strong>
              <span>{snapshot ? `${snapshot.state.stepIndex + 1} / ${draft.steps.length}` : '—'}</span>
            </div>
            <div className="row-buttons">
              <button className="button primary" onClick={() => void preview(false)} disabled={!snapshot}>Preview step</button>
              <button className="button ghost" onClick={() => void preview(true)} disabled={!snapshot}>From start</button>
            </div>
            <div className="row-buttons">
              <button className="button ghost" onClick={() => void move(-1)} disabled={!snapshot?.state.isRunning || snapshot.state.stepIndex <= 0}>← Prev</button>
              <button className="button ghost" onClick={() => void move(1)} disabled={!snapshot?.state.isRunning}>Next →</button>
              <button className="button danger" onClick={() => void stop()} disabled={!snapshot?.state.isRunning}>Stop</button>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><span>Tokens</span></div>
            <div className="token-grid">
              <button className="token" onClick={() => promptToken('btn')}>{'{{btn}}'}</button>
              <button className="token" onClick={() => promptToken('kbd')}>{'{{kbd}}'}</button>
              <button className="token" onClick={() => promptToken('badge')}>{'{{badge}}'}</button>
              <button className="token" onClick={() => promptToken('link')}>{'{{link}}'}</button>
              <button className="token" onClick={() => promptToken('icon')}>{'{{icon}}'}</button>
              <button className="token" onClick={() => void tokenFromPicker('icon-of')}>{'{{icon-of}}'}</button>
              <button className="token" onClick={() => void tokenFromPicker('el')}>{'{{el}}'}</button>
              <button className="token" onClick={() => insertToken('`code`', true)}>{'`code`'}</button>
            </div>
            <p className="muted">Tokens insert into the body at the cursor. Picker tokens switch to the page tab.</p>
          </section>

          <section className="panel">
            <div className="panel-head"><span>Diagnostics</span><button className="mini" onClick={() => void checkSelectors()}>Check selectors</button></div>
            {errors.length ? (
              <ul className="error-list">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
            ) : <p className="ok-line">✓ Schema checks pass</p>}
            {reports.length ? (
              <div className="report-list">
                {reports.map((report) => (
                  <div className="report-row" key={report.selector}>
                    <code>{report.selector}</code>
                    <span className={report.count === 1 ? 'report-ok' : 'report-bad'}>{report.error ? 'invalid' : `${report.count} match${report.count === 1 ? '' : 'es'}`}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          <section className="panel">
            <div className="panel-head"><span>Bridge</span></div>
            <dl className="meta-list">
              <div><dt>Protocol</dt><dd>{snapshot?.protocolVersion ?? '—'}</dd></div>
              <div><dt>Core</dt><dd>{snapshot?.coreVersion ?? '—'}</dd></div>
              <div><dt>Context</dt><dd>{snapshot ? Object.entries(snapshot.metadata.currentContext).map(([key, value]) => `${key}=${value}`).join(', ') || '—' : '—'}</dd></div>
              <div><dt>Actions</dt><dd>{snapshot?.metadata.registeredActions.join(', ') || '—'}</dd></div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

function TourEditor({
  draft,
  labels,
  defaults,
  onTour,
  onLabels,
  onDefaults,
}: {
  draft: TourConfig;
  labels: TourLabels;
  defaults: StepDefaults;
  onTour: (patch: Partial<TourConfig>) => void;
  onLabels: (patch: Partial<TourLabels>) => void;
  onDefaults: (patch: Partial<StepDefaults>) => void;
}) {
  return (
    <div className="editor-stack">
      <section className="editor-card">
        <h2>Tour</h2>
        <div className="field-grid">
          {field('ID', <input value={draft.id} onChange={(event) => onTour({ id: event.target.value })} />)}
          {field('Version', <input type="number" min={1} value={draft.version} onChange={(event) => onTour({ version: Number(event.target.value) })} />)}
          {field('Mode', <select value={draft.mode} onChange={(event) => onTour({ mode: event.target.value as TourConfig['mode'] })}><option value="tour">tour</option><option value="coach">coach (future)</option><option value="beacons">beacons (future)</option></select>)}
          {field('Route', <input value={draft.route ?? ''} onChange={(event) => { const next = { ...draft }; if (event.target.value) next.route = event.target.value; else delete next.route; onTour(next); }} placeholder="/room/*" />)}
          {field('Locale', <select value={draft.locale ?? ''} onChange={(event) => { const next = { ...draft }; if (event.target.value) next.locale = event.target.value as 'en' | 'ru'; else delete next.locale; onTour(next); }}><option value="">inherit</option><option value="en">en</option><option value="ru">ru</option></select>)}
        </div>
      </section>
      <section className="editor-card">
        <h2>Labels</h2>
        <div className="field-grid four">
          {field('Next', <input value={labels.next ?? ''} onChange={(event) => onLabels({ next: event.target.value || undefined })} placeholder="inherit" />)}
          {field('Back', <input value={labels.prev ?? ''} onChange={(event) => onLabels({ prev: event.target.value || undefined })} placeholder="inherit" />)}
          {field('Skip', <input value={labels.skip ?? ''} onChange={(event) => onLabels({ skip: event.target.value || undefined })} placeholder="inherit" />)}
          {field('Done', <input value={labels.done ?? ''} onChange={(event) => onLabels({ done: event.target.value || undefined })} placeholder="inherit" />)}
        </div>
      </section>
      <section className="editor-card">
        <h2>Tour defaults</h2>
        <DefaultsFields value={defaults} onChange={onDefaults} />
      </section>
    </div>
  );
}

function DefaultsFields({ value, onChange }: { value: StepDefaults; onChange: (patch: Partial<StepDefaults>) => void }) {
  const set = <K extends keyof StepDefaults>(key: K, next: StepDefaults[K] | undefined) => onChange({ [key]: next } as Partial<StepDefaults>);
  return (
    <div className="field-grid">
      {field('Placement', <select value={value.placement ?? ''} onChange={(event) => set('placement', (event.target.value || undefined) as Placement | undefined)}><option value="">inherit</option><option value="auto">auto</option><option value="top">top</option><option value="bottom">bottom</option><option value="left">left</option><option value="right">right</option><option value="center">center</option></select>)}
      {field('Padding', <input type="number" min={0} value={value.padding ?? ''} onChange={(event) => set('padding', parseNumber(event.target.value))} placeholder="4" />)}
      {field('Radius', <input value={value.radius ?? ''} onChange={(event) => { const raw = event.target.value; set('radius', raw === '' ? undefined : raw === 'auto' ? 'auto' : Number(raw)); }} placeholder="auto / 12" />)}
      {field('Animation', <select value={value.animation ?? ''} onChange={(event) => set('animation', (event.target.value || undefined) as Animation | undefined)}><option value="">inherit</option><option value="morph">morph</option><option value="fade">fade</option><option value="none">none</option></select>)}
      {field('Backdrop click', <select value={value.backdropClick ?? ''} onChange={(event) => set('backdropClick', (event.target.value || undefined) as BackdropClick | undefined)}><option value="">inherit</option><option value="ignore">ignore</option><option value="close">close</option></select>)}
      {field('Missing target', <select value={value.missingTarget ?? ''} onChange={(event) => set('missingTarget', (event.target.value || undefined) as MissingTarget | undefined)}><option value="">inherit</option><option value="skip">skip</option><option value="center">center</option><option value="error">error</option></select>)}
      {field('Wait for target, ms', <input type="number" min={0} value={value.waitForTargetMs ?? ''} onChange={(event) => set('waitForTargetMs', parseInteger(event.target.value))} placeholder="0" />)}
      {field('Allow interaction', <select value={selectBoolean(value.allowInteraction)} onChange={(event) => set('allowInteraction', parseBoolean(event.target.value))}><option value="inherit">inherit</option><option value="false">false</option><option value="true">true</option></select>)}
      {field('Overlap', <select value={value.overlap ?? ''} onChange={(event) => set('overlap', (event.target.value || undefined) as Overlap | undefined)}><option value="">inherit</option><option value="avoid">avoid</option><option value="allow">allow</option></select>)}
      {field('Draggable', <select value={selectBoolean(value.draggable)} onChange={(event) => set('draggable', parseBoolean(event.target.value))}><option value="inherit">inherit</option><option value="false">false</option><option value="true">true</option></select>)}
      {field('Floating', <select value={selectBoolean(value.floating)} onChange={(event) => set('floating', parseBoolean(event.target.value))}><option value="inherit">inherit</option><option value="false">false</option><option value="true">true</option></select>)}
      {field('Floating position', <select value={value.floatingPosition ?? ''} onChange={(event) => set('floatingPosition', (event.target.value || undefined) as FloatingPosition | undefined)}><option value="">inherit</option><option value="top-left">top-left</option><option value="top-right">top-right</option><option value="bottom-left">bottom-left</option><option value="bottom-right">bottom-right</option><option value="center">center</option></select>)}
    </div>
  );
}

function StepEditor({
  step,
  index,
  bodyRef,
  targetMode,
  onTargetMode,
  onField,
  onDefaults,
  onTargets,
  onPick,
  onPickerToken,
  onPromptToken,
  onInsertCode,
}: {
  step: TourStep;
  index: number;
  bodyRef: RefObject<HTMLTextAreaElement | null>;
  targetMode: 'none' | 'single' | 'multi';
  onTargetMode: (mode: 'none' | 'single' | 'multi') => void;
  onField: <K extends keyof TourStep>(key: K, value: TourStep[K] | undefined) => void;
  onDefaults: <K extends keyof StepDefaults>(key: K, value: StepDefaults[K] | undefined) => void;
  onTargets: (targets: TourTarget[]) => void;
  onPick: (callback: (selector: string, kind?: string) => void) => void;
  onPickerToken: (kind: 'icon-of' | 'el') => void;
  onPromptToken: (kind: 'btn' | 'kbd' | 'badge' | 'link' | 'icon') => void;
  onInsertCode: () => void;
}) {
  const updateTarget = (targetIndex: number, patch: Partial<TourTarget>) => {
    onTargets((step.targets ?? []).map((target, itemIndex) => {
      if (itemIndex === targetIndex) return { ...target, ...patch };
      if (patch.primary) return { ...target, primary: undefined };
      return target;
    }));
  };
  return (
    <div className="editor-stack">
      <section className="editor-card">
        <div className="card-title"><h2>Step {index + 1}</h2><span className="mono">{step.id}</span></div>
        <div className="field-grid">
          {field('ID', <input value={step.id} onChange={(event) => onField('id', event.target.value)} />)}
          {field('Since version', <input type="number" min={1} value={step.since ?? ''} onChange={(event) => onField('since', parseInteger(event.target.value))} placeholder="inherit" />)}
        </div>
        {field('Title', <input value={step.title} onChange={(event) => onField('title', event.target.value)} />)}
        <label className="field">
          <span>Body</span>
          <textarea ref={bodyRef} className="body-area" value={step.body} onChange={(event) => onField('body', event.target.value)} rows={7} />
          <small>Micro-Markdown and UI tokens are supported.</small>
        </label>
        <div className="token-grid compact">
          <button className="token" onClick={() => onPromptToken('btn')}>Button</button>
          <button className="token" onClick={() => onPromptToken('kbd')}>Keyboard</button>
          <button className="token" onClick={() => onPromptToken('badge')}>Badge</button>
          <button className="token" onClick={() => onPromptToken('link')}>Link</button>
          <button className="token" onClick={() => onPromptToken('icon')}>Icon</button>
          <button className="token" onClick={() => onPickerToken('icon-of')}>Icon of element</button>
          <button className="token" onClick={() => onPickerToken('el')}>Element sample</button>
          <button className="token" onClick={onInsertCode}>Inline code</button>
        </div>
      </section>

      <section className="editor-card">
        <h2>Targets</h2>
        <div className="segmented">
          {(['none', 'single', 'multi'] as const).map((mode) => <button key={mode} className={targetMode === mode ? 'is-active' : ''} onClick={() => onTargetMode(mode)}>{mode}</button>)}
        </div>
        {targetMode === 'single' ? (
          <div className="selector-row">
            <input value={step.target ?? ''} onChange={(event) => onField('target', event.target.value)} placeholder="[data-cueline='board']" />
            <button className="mini" onClick={() => onPick((selector) => onField('target', selector))}>Pick</button>
          </div>
        ) : null}
        {targetMode === 'multi' ? (
          <div className="target-list">
            {(step.targets ?? []).map((target, targetIndex) => (
              <div className="target-row" key={`${target.selector}-${targetIndex}`}>
                <input value={target.selector} onChange={(event) => updateTarget(targetIndex, { selector: event.target.value })} placeholder="[data-cueline='zone-a']" />
                <label className="inline-check"><input type="checkbox" checked={Boolean(target.primary)} onChange={(event) => updateTarget(targetIndex, { primary: event.target.checked || undefined })} /> primary</label>
                <input className="tiny-input" type="number" min={0} value={target.padding ?? ''} onChange={(event) => updateTarget(targetIndex, { padding: parseNumber(event.target.value) })} placeholder="padding" />
                <input className="tiny-input" value={target.radius ?? ''} onChange={(event) => updateTarget(targetIndex, { radius: event.target.value === '' ? undefined : event.target.value === 'auto' ? 'auto' : Number(event.target.value) })} placeholder="radius" />
                <button className="mini" onClick={() => onPick((selector) => updateTarget(targetIndex, { selector }))}>Pick</button>
                <button className="mini danger-text" onClick={() => onTargets((step.targets ?? []).filter((_, itemIndex) => itemIndex !== targetIndex))}>×</button>
              </div>
            ))}
            <button className="mini" onClick={() => onTargets([...(step.targets ?? []), { selector: '' }])}>+ Target</button>
          </div>
        ) : null}
      </section>

      <section className="editor-card">
        <h2>Conditions</h2>
        <ConditionsEditor value={step.when} onChange={(when) => onField('when', when)} />
      </section>

      <section className="editor-card">
        <h2>Media</h2>
        <label className="inline-check"><input type="checkbox" checked={Boolean(step.media)} onChange={(event) => onField('media', event.target.checked ? defaultMedia() : undefined)} /> Add media</label>
        {step.media ? (
          <div className="field-grid">
            {field('Type', <select value={step.media.type} onChange={(event) => onField('media', { ...step.media!, type: event.target.value as 'image' | 'video' })}><option value="image">image</option><option value="video">video</option></select>)}
            {field('Source', <input value={step.media.src} onChange={(event) => onField('media', { ...step.media!, src: event.target.value })} placeholder="/guide.webp" />)}
            {field('Alt', <input value={step.media.alt ?? ''} onChange={(event) => onField('media', { ...step.media!, alt: event.target.value })} />)}
            {field('Aspect ratio', <input value={step.media.aspectRatio ?? ''} onChange={(event) => onField('media', { ...step.media!, aspectRatio: event.target.value })} placeholder="16/9" />)}
            {field('Controls', <select value={selectBoolean(step.media.controls)} onChange={(event) => onField('media', { ...step.media!, controls: parseBoolean(event.target.value) })}><option value="inherit">inherit</option><option value="true">true</option><option value="false">false</option></select>)}
          </div>
        ) : null}
      </section>

      <section className="editor-card">
        <h2>Step overrides</h2>
        <DefaultsFields value={step as StepDefaults} onChange={(patch) => { for (const key of Object.keys(patch) as Array<keyof StepDefaults>) onDefaults(key, patch[key]); }} />
        <p className="muted">Empty values inherit from the tour and library defaults.</p>
      </section>
    </div>
  );
}

function ConditionsEditor({ value, onChange }: { value: TourStep['when']; onChange: (value: TourStep['when']) => void }) {
  const when = value ?? {};
  const rows = Object.entries(when);
  const setRow = (key: string, raw: string, oldKey: string) => {
    const next = { ...when };
    if (oldKey !== key) delete next[oldKey];
    const parts = raw.split(',').map((item) => item.trim()).filter(Boolean);
    if (!parts.length) delete next[key];
    else {
      const converted = parts.map((item) => item === 'true' ? true : item === 'false' ? false : item);
      next[key] = converted.length === 1 ? converted[0]! : converted;
    }
    onChange(Object.keys(next).length ? next : undefined);
  };
  return (
    <div className="conditions">
      {rows.map(([key, expected]) => (
        <div className="condition-row" key={key}>
          <input value={key} onChange={(event) => setRow(event.target.value, Array.isArray(expected) ? expected.join(', ') : String(expected), key)} placeholder="role" />
          <input value={Array.isArray(expected) ? expected.join(', ') : String(expected)} onChange={(event) => setRow(key, event.target.value, key)} placeholder="admin, host" />
        </div>
      ))}
      <button className="mini" onClick={() => { onChange({ ...when, role: 'admin' }); }}>+ Condition</button>
      <p className="muted">Different keys are AND; comma-separated values are OR. Built-in <code>viewport</code> accepts mobile / tablet / desktop.</p>
    </div>
  );
}
