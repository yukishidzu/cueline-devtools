import './style.css';
import { browser } from 'wxt/browser';

interface BridgeTour {
  id: string;
  version: number;
  config: unknown;
}

interface BridgeState {
  activeTourId: string | null;
  stepIndex: number;
  isRunning: boolean;
}

interface BridgeMetadata {
  contextSchema: Array<{ key: string; label?: string; values?: string[] }>;
  currentContext: Record<string, string | boolean>;
  registeredActions: string[];
  registeredIcons: string[];
}

interface BridgeSnapshot {
  protocolVersion: number;
  coreVersion: string;
  tours: BridgeTour[];
  state: BridgeState;
  metadata: BridgeMetadata;
}

const app = document.querySelector<HTMLDivElement>('#app')!;
let snapshot: BridgeSnapshot | null = null;
let error: string | null = null;
let busy = false;

const escapeHtml = (value: unknown) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[character] ?? character));

const inspectPage = () => {
  const bridge = (window as unknown as { __CUELINE_BRIDGE__?: {
    protocolVersion: number;
    coreVersion: string;
    getRegisteredTours: () => BridgeTour[];
    getState: () => BridgeState;
    getHostMetadata: () => BridgeMetadata;
  } }).__CUELINE_BRIDGE__;
  if (!bridge) return null;
  return {
    protocolVersion: bridge.protocolVersion,
    coreVersion: bridge.coreVersion,
    tours: bridge.getRegisteredTours(),
    state: bridge.getState(),
    metadata: bridge.getHostMetadata(),
  } satisfies BridgeSnapshot;
};

const startTour = (config: unknown) => {
  const bridge = (window as unknown as { __CUELINE_BRIDGE__?: { previewConfig: (config: unknown, stepIndex?: number) => void } }).__CUELINE_BRIDGE__;
  if (!bridge) return false;
  bridge.previewConfig(config, 0);
  return true;
};

const goToStep = (stepIndex: number) => {
  const bridge = (window as unknown as { __CUELINE_BRIDGE__?: { goToStep: (stepIndex: number) => void } }).__CUELINE_BRIDGE__;
  if (!bridge) return false;
  bridge.goToStep(stepIndex);
  return true;
};

const stopTour = () => {
  const bridge = (window as unknown as { __CUELINE_BRIDGE__?: { stop: () => void } }).__CUELINE_BRIDGE__;
  if (!bridge) return false;
  bridge.stop();
  return true;
};

async function executeInPage<T>(
  tabId: number,
  func: (...args: never[]) => T,
  args: unknown[] = [],
): Promise<T | null> {
  const results = await browser.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: func as (...args: unknown[]) => unknown,
    args,
  } as never);
  return (results[0]?.result as T | undefined) ?? null;
}

async function activeTabId(): Promise<number | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

function stepTotal(tour: BridgeTour | undefined): number {
  const steps = (tour?.config as { steps?: unknown[] } | undefined)?.steps;
  return Array.isArray(steps) ? steps.length : 0;
}

function render(): void {
  if (!snapshot) {
    app.innerHTML = `
      <div class="shell">
        <header class="top">
          <div class="brand"><span class="mark">C</span><div><strong>Cueline DevTools</strong><span>Bridge v1 inspector</span></div></div>
          <button class="icon-button" data-action="refresh" title="Rescan page">⟳</button>
        </header>
        <section class="empty">
          <span class="dot dot-off"></span>
          <h1>No bridge on this page</h1>
          <p>Open a page where Cueline is running with <code>devtools: true</code>.</p>
          ${error ? `<pre class="error">${escapeHtml(error)}</pre>` : ''}
          <pre class="snippet">const cueline = createCueline({
  devtools: true,
});</pre>
          <button class="primary" data-action="refresh">Check again</button>
          <button class="ghost wide" data-action="studio">Open Studio</button>
        </section>
      </div>`;
    return;
  }

  const state = snapshot.state;
  const activeTour = snapshot.tours.find((tour) => tour.id === state.activeTourId);
  const total = stepTotal(activeTour);
  const context = Object.entries(snapshot.metadata.currentContext);
  const tours = snapshot.tours.map((tour) => `
    <article class="tour ${tour.id === state.activeTourId ? 'tour-active' : ''}">
      <div>
        <strong>${escapeHtml(tour.id)}</strong>
        <span>v${escapeHtml(tour.version)} · ${stepTotal(tour)} steps</span>
      </div>
      <button class="ghost" data-action="start" data-tour="${escapeHtml(tour.id)}">
        ${tour.id === state.activeTourId ? 'Restart' : 'Preview'}
      </button>
    </article>`).join('');

  app.innerHTML = `
    <div class="shell">
      <header class="top">
        <div class="brand"><span class="mark">C</span><div><strong>Cueline DevTools</strong><span>Bridge v1 · core ${escapeHtml(snapshot.coreVersion)}</span></div></div>
        <button class="icon-button" data-action="refresh" title="Rescan page">⟳</button>
      </header>

      <section class="status">
        <span class="dot ${state.isRunning ? 'dot-on' : 'dot-ready'}"></span>
        <div>
          <strong>${state.isRunning ? 'Tour running' : 'Bridge connected'}</strong>
          <span>${snapshot.tours.length} registered · ${snapshot.metadata.registeredActions.length} actions · ${snapshot.metadata.registeredIcons.length} icons</span>
        </div>
      </section>

      <section class="tours">
        <div class="section-title"><span>Tours</span><span>${snapshot.tours.length}</span></div>
        ${tours || '<p class="muted">No tours registered on this page.</p>'}
      </section>

      <section class="state">
        <div class="state-head">
          <div>
            <span class="label">ACTIVE TOUR</span>
            <strong>${activeTour ? escapeHtml(activeTour.id) : 'None'}</strong>
          </div>
          <span class="step">${state.isRunning ? `${state.stepIndex + 1}${total ? ` / ${total}` : ''}` : 'idle'}</span>
        </div>
        <div class="controls">
          <button class="ghost" data-action="step" data-step="${state.stepIndex - 1}" ${!state.isRunning || state.stepIndex <= 0 ? 'disabled' : ''}>← Prev</button>
          <button class="ghost" data-action="step" data-step="${state.stepIndex + 1}" ${!state.isRunning || (total > 0 && state.stepIndex >= total - 1) ? 'disabled' : ''}>Next →</button>
          <button class="danger" data-action="stop" ${state.isRunning ? '' : 'disabled'}>Stop</button>
        </div>
      </section>

      <section class="context">
        <div class="section-title"><span>Context</span><span>${context.length}</span></div>
        <div class="chips">
          ${context.length
            ? context.map(([key, value]) => `<span class="chip"><b>${escapeHtml(key)}</b> ${escapeHtml(value)}</span>`).join('')
            : '<span class="muted">No context values.</span>'}
        </div>
        <p class="hint">${snapshot.metadata.contextSchema.length} schema keys · ${snapshot.metadata.registeredActions.length} actions</p>
      </section>

      <footer><span>Bridge v${snapshot.protocolVersion}</span><button class="studio-link" data-action="studio">Open Studio →</button></footer>
    </div>`;
}

async function refresh(): Promise<void> {
  try {
    const tabId = await activeTabId();
    if (tabId === null) throw new Error('No active tab.');
    snapshot = await executeInPage<BridgeSnapshot>(tabId, inspectPage as never);
    error = null;
  } catch (cause) {
    snapshot = null;
    error = cause instanceof Error ? cause.message : String(cause);
  }
  render();
}

async function runAction(action: () => Promise<void>): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    await action();
  } finally {
    busy = false;
    await refresh();
  }
}

app.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'refresh') {
    void refresh();
    return;
  }
  if (action === 'studio') {
    void (async () => {
      const tabId = await activeTabId();
      if (tabId === null) return;
      await browser.tabs.create({ url: browser.runtime.getURL(`/studio.html?tab=${tabId}`) });
      window.close();
    })();
    return;
  }
  const tabPromise = activeTabId();
  if (action === 'start') {
    const tour = snapshot?.tours.find((item) => item.id === target.dataset.tour);
    if (!tour) return;
    void runAction(async () => {
      const tabId = await tabPromise;
      if (tabId === null) return;
      await executeInPage(tabId, startTour as never, [tour.config]);
      await new Promise((resolve) => window.setTimeout(resolve, 120));
    });
  } else if (action === 'step') {
    const stepIndex = Number(target.dataset.step);
    void runAction(async () => {
      const tabId = await tabPromise;
      if (tabId === null || !Number.isInteger(stepIndex) || stepIndex < 0) return;
      await executeInPage(tabId, goToStep as never, [stepIndex]);
      await new Promise((resolve) => window.setTimeout(resolve, 120));
    });
  } else if (action === 'stop') {
    void runAction(async () => {
      const tabId = await tabPromise;
      if (tabId === null) return;
      await executeInPage(tabId, stopTour as never, []);
    });
  }
});

void refresh();
window.setInterval(() => {
  if (!busy) void refresh();
}, 900);
