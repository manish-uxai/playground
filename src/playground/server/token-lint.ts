export interface ThemeTokens {
  colors: Record<string, string>;
  spacing: Record<string, number>;
  radius: Record<string, string>;
  fonts: Record<string, string>;
  text: Record<string, string>;
}

export interface TokenFinding {
  line: number;
  raw: string;
  kind: 'color' | 'spacing' | 'radius' | 'font' | 'text' | 'arbitrary';
  suggestion: string | null;
  severity: 'high' | 'medium';
}

function parseTheme(css: string): Record<string, string> {
  const block = css.match(/@theme\s*\{([\s\S]*?)\}/)?.[1] ?? '';
  const tokens: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens[m[1]] = m[2].trim();
  }
  return tokens;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const h = hex.replace('#', '');
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16),
      parseInt(h[1] + h[1], 16),
      parseInt(h[2] + h[2], 16),
    ];
  }
  if (h.length === 6 || h.length === 8) {
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  return null;
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function parsePx(value: string): number | null {
  const m = value.match(/^([\d.]+)px$/);
  return m ? parseFloat(m[1]) : null;
}

function parseRem(value: string): number | null {
  const m = value.match(/^([\d.]+)rem$/);
  return m ? parseFloat(m[1]) * 16 : null;
}

function toPx(value: string): number | null {
  return parsePx(value) ?? parseRem(value);
}

export function buildThemeTokens(css: string): ThemeTokens {
  const raw = parseTheme(css);
  const colors: Record<string, string> = {};
  const spacing: Record<string, number> = {};
  const radius: Record<string, string> = {};
  const fonts: Record<string, string> = {};
  const text: Record<string, string> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (key.startsWith('--color-')) colors[key] = value;
    else if (key.startsWith('--spacing-')) {
      const px = toPx(value);
      if (px !== null) spacing[key] = px;
    } else if (key.startsWith('--radius-')) radius[key] = value;
    else if (key.startsWith('--font-')) fonts[key] = value;
    else if (key.startsWith('--text-')) text[key] = value;
  }

  return { colors, spacing, radius, fonts, text };
}

function nearestColorToken(
  hex: string,
  colors: Record<string, string>,
): string | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  let best: string | null = null;
  let bestDist = Infinity;
  for (const [token, value] of Object.entries(colors)) {
    const tokenRgb = hexToRgb(value.startsWith('#') ? value : '');
    if (!tokenRgb) continue;
    const dist = colorDistance(rgb, tokenRgb);
    if (dist < bestDist) {
      bestDist = dist;
      best = token;
    }
  }
  return bestDist < 80 ? best : null;
}

function nearestSpacingToken(
  px: number,
  spacing: Record<string, number>,
): string | null {
  let best: string | null = null;
  let bestDist = Infinity;
  for (const [token, value] of Object.entries(spacing)) {
    const dist = Math.abs(px - value);
    if (dist < bestDist) {
      bestDist = dist;
      best = token;
    }
  }
  return bestDist <= 4 ? best : null;
}

function addFinding(
  findings: TokenFinding[],
  line: number,
  raw: string,
  kind: TokenFinding['kind'],
  suggestion: string | null,
): void {
  findings.push({
    line,
    raw,
    kind,
    suggestion,
    severity: suggestion ? 'high' : 'medium',
  });
}

export function lintComponentTokens(
  componentSource: string,
  themeCss: string,
): TokenFinding[] {
  const theme = buildThemeTokens(themeCss);
  const findings: TokenFinding[] = [];
  const lines = componentSource.split('\n');

  const hexRegex = /#[0-9a-fA-F]{3,8}\b/g;
  const rgbRegex = /(?:rgb|rgba|hsl|hsla)\([^)]+\)/g;
  const arbitraryRegex = /\[[^\]]+\]/g;
  const pxRegex = /['"]?(\d+(?:\.\d+)?)px['"]?/g;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    for (const match of line.matchAll(hexRegex)) {
      const raw = match[0];
      const suggestion = nearestColorToken(raw, theme.colors);
      addFinding(findings, lineNum, raw, 'color', suggestion);
    }

    for (const match of line.matchAll(rgbRegex)) {
      addFinding(findings, lineNum, match[0], 'color', null);
    }

    for (const match of line.matchAll(arbitraryRegex)) {
      const raw = match[0];
      const inner = raw.slice(1, -1);
      let suggestion: string | null = null;
      let kind: TokenFinding['kind'] = 'arbitrary';

      if (inner.startsWith('#')) {
        suggestion = nearestColorToken(inner, theme.colors);
        kind = 'color';
      } else if (inner.endsWith('px')) {
        const px = parsePx(inner);
        if (px !== null) {
          suggestion = nearestSpacingToken(px, theme.spacing);
          kind = 'spacing';
        }
      }

      addFinding(findings, lineNum, raw, kind, suggestion);
    }

    if (line.includes('style')) {
      for (const match of line.matchAll(pxRegex)) {
        const px = parseFloat(match[1]);
        const suggestion = nearestSpacingToken(px, theme.spacing);
        addFinding(findings, lineNum, `${match[1]}px`, 'spacing', suggestion);
      }
    }
  }

  return findings;
}
