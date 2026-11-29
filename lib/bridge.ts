import { browser } from 'wxt/browser';
import type { BridgeSnapshot, PickedElement, SelectorReport, TourConfig } from './types';

export async function executeInPage<T>(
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

const inspectPage = () => {
  const bridge = (window as unknown as {
    __CUELINE_BRIDGE__?: {
      protocolVersion: number;
      coreVersion: string;
      getRegisteredTours: () => unknown[];
      getState: () => unknown;
      getHostMetadata: () => unknown;
    };
  }).__CUELINE_BRIDGE__;
  if (!bridge) return null;
  return {
    protocolVersion: bridge.protocolVersion,
    coreVersion: bridge.coreVersion,
    tours: bridge.getRegisteredTours(),
    state: bridge.getState(),
    metadata: bridge.getHostMetadata(),
  } as BridgeSnapshot;
};

const previewConfig = (config: TourConfig, stepIndex: number) => {
  const bridge = (window as unknown as {
    __CUELINE_BRIDGE__?: { previewConfig: (config: TourConfig, stepIndex?: number) => void };
  }).__CUELINE_BRIDGE__;
  if (!bridge) return false;
  bridge.previewConfig(config, stepIndex);
  return true;
};

const goToStep = (stepIndex: number) => {
  const bridge = (window as unknown as { __CUELINE_BRIDGE__?: { goToStep: (stepIndex: number) => void } }).__CUELINE_BRIDGE__;
  if (!bridge) return false;
  bridge.goToStep(stepIndex);
  return true;
};

const stopBridge = () => {
  const bridge = (window as unknown as { __CUELINE_BRIDGE__?: { stop: () => void } }).__CUELINE_BRIDGE__;
  if (!bridge) return false;
  bridge.stop();
  return true;
};

const checkSelectors = (selectors: string[]) => selectors.map((selector) => {
  try {
    const nodes = document.querySelectorAll(selector);
    return {
      selector,
      count: nodes.length,
    } satisfies SelectorReport;
  } catch {
    return { selector, count: 0, error: true } satisfies SelectorReport;
  }
});

const pickElement = () => new Promise<PickedElement>((resolve) => {
  document.getElementById('cueline-picker-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'cueline-picker-overlay';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483647',
    pointerEvents: 'none',
    cursor: 'crosshair',
    fontFamily: 'Inter, system-ui, sans-serif',
  });
  const box = document.createElement('div');
  Object.assign(box.style, {
    position: 'fixed',
    border: '2px solid #a9b8ed',
    borderRadius: '6px',
    background: 'rgb(169 184 237 / 12%)',
    boxShadow: '0 0 0 9999px rgb(17 17 20 / 38%)',
    pointerEvents: 'none',
    transition: 'all 40ms linear',
  });
  const bar = document.createElement('div');
  Object.assign(bar.style, {
    position: 'fixed',
    top: '12px',
    left: '50%',
    transform: 'translateX(-50%)',
    padding: '8px 12px',
    borderRadius: '8px',
    background: '#242323',
    color: '#eeeae6',
    border: '1px solid #a9b8ed',
    font: '12px Inter, system-ui, sans-serif',
    pointerEvents: 'none',
  });
  bar.textContent = 'Click an element to select it · Esc to cancel';
  overlay.append(box, bar);
  document.documentElement.append(overlay);

  let current: Element | null = null;
  const selectorFor = (element: Element) => {
    const cueline = element.closest('[data-cueline]');
    if (cueline) {
      return { selector: `[data-cueline="${CSS.escape(cueline.getAttribute('data-cueline') ?? '')}"]`, kind: 'stable' as const };
    }
    const testId = element.closest('[data-testid]');
    if (testId) {
      return { selector: `[data-testid="${CSS.escape(testId.getAttribute('data-testid') ?? '')}"]`, kind: 'testid' as const };
    }
    if (element.id && !/[:[\]]/.test(element.id) && document.querySelectorAll(`#${CSS.escape(element.id)}`).length === 1) {
      return { selector: `#${CSS.escape(element.id)}`, kind: 'id' as const };
    }
    const aria = element.getAttribute('aria-label');
    if (aria && document.querySelectorAll(`[aria-label="${CSS.escape(aria)}"]`).length === 1) {
      return { selector: `[aria-label="${CSS.escape(aria)}"]`, kind: 'aria' as const };
    }
    const path: string[] = [];
    let node: Element | null = element;
    while (node && node !== document.body && path.length < 4) {
      let part = node.tagName.toLowerCase();
      const parentElement: Element | null = node.parentElement;
      if (parentElement) {
        const siblings = [...parentElement.children].filter((child) => child.tagName === node?.tagName);
        if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
      }
      path.unshift(part);
      node = parentElement;
    }
    return { selector: path.join(' > '), kind: 'structural' as const };
  };
  const info = (element: Element): PickedElement => {
    const found = selectorFor(element);
    return {
      selector: found.selector,
      kind: found.kind,
      tag: element.tagName.toLowerCase(),
      text: (element.textContent ?? '').trim().slice(0, 80),
      hasSvg: element.tagName.toLowerCase() === 'svg' || Boolean(element.querySelector('svg')),
    };
  };
  const onMove = (event: MouseEvent) => {
    const element = document.elementFromPoint(event.clientX, event.clientY);
    if (!element || overlay.contains(element)) return;
    current = element;
    const rect = element.getBoundingClientRect();
    Object.assign(box.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    const found = selectorFor(element);
    bar.textContent = `${element.tagName.toLowerCase()} · ${found.kind} · click to select · Esc to cancel`;
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    cleanup();
    resolve({ cancelled: true });
  };
  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const element = current;
    cleanup();
    resolve(element ? info(element) : { cancelled: true });
  };
  const cleanup = () => {
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
  };
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
});

export async function readBridge(tabId: number): Promise<BridgeSnapshot | null> {
  return executeInPage(tabId, inspectPage as never);
}

export async function previewTour(tabId: number, config: TourConfig, stepIndex: number): Promise<boolean> {
  return Boolean(await executeInPage(tabId, previewConfig as never, [config, stepIndex]));
}

export async function goToTourStep(tabId: number, stepIndex: number): Promise<boolean> {
  return Boolean(await executeInPage(tabId, goToStep as never, [stepIndex]));
}

export async function stopTour(tabId: number): Promise<boolean> {
  return Boolean(await executeInPage(tabId, stopBridge as never));
}

export async function inspectSelectors(tabId: number, selectors: string[]): Promise<SelectorReport[]> {
  return (await executeInPage(tabId, checkSelectors as never, [selectors])) ?? [];
}

export async function pickPageElement(tabId: number): Promise<PickedElement> {
  return (await executeInPage(tabId, pickElement as never)) ?? { cancelled: true };
}
