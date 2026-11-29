import { parse, stringify } from 'yaml';
import { normalizeTour } from './draft';
import type { TourConfig } from './types';

export function parseTourText(text: string): TourConfig {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('The file is empty.');
  const input = trimmed.startsWith('{') ? JSON.parse(trimmed) : parse(trimmed);
  return normalizeTour(input);
}

export function serializeTour(tour: TourConfig, format: 'yaml' | 'json'): string {
  if (format === 'json') return `${JSON.stringify(tour, null, 2)}\n`;
  const header = '# yaml-language-server: $schema=./node_modules/@cueline/schema/schema.json\n';
  return `${header}${stringify(tour, { lineWidth: 0 })}`;
}

export function downloadText(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
