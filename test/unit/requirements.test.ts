import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(path, 'utf8');
const files = (folder: string, end: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith(end))
    .map((name) => `${folder}/${name}`);
const sources = files('src', '.ts').map((file) => ({ file, text: read(file) }));

/** Rows of the tables in the specification. Those for a later version name it first. */
const requirements = [
  ...read('docs/spec.md').matchAll(/^\| ([A-Z0-9]+-\d+) \| (\*\*0\.\d\.\*\*)?/gm),
].map(([, id = '', later]) => ({ id, later: later !== undefined }));
const titles = ['test', 'a11y', 'e2e']
  .filter(existsSync)
  .flatMap((folder) => files(folder, '.ts'))
  .flatMap((file) => [
    ...read(file).matchAll(/(?:\b(?:test|it|describe)|\])\)?\(\s*(['"`])(.*?)\1/gs),
  ])
  .map(([, , title = '']) => title)
  .join('\n');
const report = read('docs/accessibility.md');
const names = (text: string, id: string): boolean => new RegExp(`\\b${id}\\b`).test(text);

describe('requirements', () => {
  it('finds the requirements', () => {
    expect(requirements.length).toBeGreaterThan(80);
  });

  it('has a test for each one of this version, or names it as a gap', () => {
    const open = requirements.filter(
      ({ id, later }) => !later && !names(titles, id) && !names(report, id),
    );
    expect(open.map(({ id }) => id)).toEqual([]);
  });
});

describe('structure', () => {
  it('SRC-7 only the sources know names of EMS-ESP', () => {
    const name =
      /burnstarts|burnworkmin|heatstarts|heatworkmin|workm\b|burngas|tapwater|curburnpow|flowtemp/;
    expect(sources.filter(({ text }) => name.test(text)).map(({ file }) => file)).toEqual([
      'src/sources/ems-esp.ts',
    ]);
  });

  it('SAFE-1 sends only commands that read', () => {
    const all = sources.map(({ text }) => text).join('\n');
    expect(all).not.toMatch(
      /callService|callApi|call_service|sendMessage|fire_event|perform-action/,
    );
    const commands = [...all.matchAll(/type: '([\w/]+\/[\w/]+)'/g)].map(([, type]) => type);
    expect([...new Set(commands)].sort()).toEqual([
      'config/entity_registry/list',
      'history/history_during_period',
      'recorder/statistics_during_period',
    ]);
  });

  it('SAFE-3 asks no third party and stores nothing', () => {
    for (const { text } of sources) {
      expect(text).not.toMatch(/https?:\/\/(?!www\.w3\.org)|\bfetch\(|XMLHttpRequest|sendBeacon/);
      expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    }
  });

  it('GAS-3 does not know the energy that EMS-ESP calculates', () => {
    for (const { text } of sources) expect(text).not.toMatch(/nrg|energy/i);
  });

  it('keeps the model free of Lit and Home Assistant', () => {
    const model = sources.filter(({ file }) => file.startsWith('src/model/'));
    expect(model.length).toBeGreaterThan(4);
    for (const { text } of model) expect(text).not.toMatch(/from '(lit|\.\.\/)/);
  });
});

describe('look', () => {
  it('USE-1 THEME-1 takes every colour from the theme', () => {
    const fixed = sources.flatMap(({ file, text }) =>
      text
        .split('\n')
        // Allowed: the fallback of a theme variable.
        .map((line) => line.replace(/var\(--[\w-]+, #[0-9a-f]{3,8}\)/g, ''))
        .filter((line) => /#[0-9a-f]{3,8}\b(?!\w)|\b(?:rgb|hsl)a?\(/i.test(line))
        .map((line) => `${file}: ${line.trim()}`),
    );
    expect(fixed).toEqual([]);
  });

  it('THEME-5 uses the font of the theme', () => {
    for (const { text } of sources) expect(text).not.toMatch(/font-family/);
  });

  it('A11Y-3 moves nothing', () => {
    for (const { text } of sources) expect(text).not.toMatch(/@keyframes|transition:|animation:/);
  });

  it('A11Y-4 A11Y-9 A11Y-20 THEME-3 THEME-4 has no dialogs, panels or fields', () => {
    for (const { text } of sources) expect(text).not.toMatch(/<(dialog|input|select)|showModal/);
  });

  it('PERF-3 checks the size of the bundle in CI', () => {
    expect(read('.github/workflows/ci.yml')).toContain('npm run size');
    expect(read('scripts/check-size.mjs')).toContain('60_000');
  });

  it('SAFE-4 says nothing about the safety of a boiler', () => {
    const texts = files('src/i18n', '.json').map(read).join('\n');
    expect(texts).not.toMatch(/\bsafe|sicher|danger|gefahr|\bfault|störung/i);
  });
});
