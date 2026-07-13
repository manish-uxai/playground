#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const DEFAULTS = {
  componentsDir: 'src/components',
  componentsExclude: ['src/components/ui'],
  themeCssPath: 'src/index.css',
  iterationsDir: 'src/playground/iterations',
  alias: { token: '@', target: 'src' },
  mountPath: '/__playground',
};

const args = process.argv.slice(2);
const command = args[0] ?? 'init';

if (command !== 'init') {
  console.error(`Unknown command: ${command}\nUsage: playground init`);
  process.exit(1);
}

const root = process.cwd();
const warnings = [];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function walk(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  const base = path.basename(dir);
  if (base === 'node_modules' || base === 'dist' || base === '.git') return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, results);
    else results.push(full);
  }
  return results;
}

function hasDefaultExport(content) {
  return /export\s+default\s/.test(content);
}

function detectAlias() {
  const tsconfigPath = path.join(root, 'tsconfig.json');
  if (!fs.existsSync(tsconfigPath)) {
    warnings.push('No tsconfig.json found. Using default alias @ -> src.');
    return { ...DEFAULTS.alias };
  }

  const tsconfig = readJson(tsconfigPath);
  const paths = tsconfig.compilerOptions?.paths ?? {};
  for (const [key, targets] of Object.entries(paths)) {
    if (!Array.isArray(targets) || targets.length === 0) continue;
    const token = key.endsWith('/*') ? key.slice(0, -2) : key;
    const target = targets[0].replace(/\/\*$/, '');
    if (token && target) return { token, target };
  }

  warnings.push('No path alias in tsconfig.json. Using default @ -> src.');
  return { ...DEFAULTS.alias };
}

function ensureViteAlias(alias) {
  const viteConfigCandidates = ['vite.config.ts', 'vite.config.js', 'vite.config.mjs'];
  const viteConfigPath = viteConfigCandidates
    .map((name) => path.join(root, name))
    .find((p) => fs.existsSync(p));

  if (!viteConfigPath) {
    warnings.push('No vite.config found. Add the alias manually if needed.');
    return;
  }

  const content = fs.readFileSync(viteConfigPath, 'utf8');
  const tokenPattern = new RegExp(`['"]${alias.token}['"]\\s*:`);
  if (
    tokenPattern.test(content) ||
    content.includes(`${alias.token}:`) ||
    content.includes('config.alias.token') ||
    content.includes('alias.token')
  ) {
    return;
  }

  warnings.push(
    `vite.config does not define alias "${alias.token}" -> "${alias.target}". Add it to resolve.alias.`,
  );
}

function detectThemeCss() {
  const cssFiles = walk(root).filter((f) => f.endsWith('.css'));
  const withTheme = cssFiles
    .map((file) => ({
      file,
      rel: path.relative(root, file).split(path.sep).join('/'),
      content: fs.readFileSync(file, 'utf8'),
    }))
    .filter((entry) => /@theme\b/.test(entry.content));

  if (withTheme.length === 0) {
    warnings.push(
      'No CSS file with an @theme block found. Audit token lint will have no tokens until themeCssPath is set.',
    );
    return DEFAULTS.themeCssPath;
  }

  if (withTheme.length === 1) return withTheme[0].rel;

  const ranked = withTheme.sort((a, b) => {
    const score = (rel) => {
      if (rel === 'src/index.css') return 0;
      if (rel.startsWith('src/') && rel.includes('index')) return 1;
      if (rel.startsWith('src/')) return 2;
      return 3;
    };
    return score(a.rel) - score(b.rel);
  });

  const others = ranked.slice(1).map((e) => e.rel);
  warnings.push(
    `Multiple @theme CSS files found. Using ${ranked[0].rel}. Alternatives: ${others.join(', ')}`,
  );
  return ranked[0].rel;
}

function countDefaultExports(dir) {
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  for (const file of walk(dir)) {
    if (!file.endsWith('.tsx')) continue;
    const content = fs.readFileSync(file, 'utf8');
    if (hasDefaultExport(content)) count += 1;
  }
  return count;
}

function detectComponentsDir() {
  const defaultDir = path.join(root, DEFAULTS.componentsDir);
  if (countDefaultExports(defaultDir) > 0) {
    return {
      componentsDir: DEFAULTS.componentsDir,
      componentsExclude: [`${DEFAULTS.componentsDir}/ui`],
    };
  }

  const srcDir = path.join(root, 'src');
  if (!fs.existsSync(srcDir)) {
    warnings.push('No src directory found. Using default componentsDir.');
    return {
      componentsDir: DEFAULTS.componentsDir,
      componentsExclude: DEFAULTS.componentsExclude,
    };
  }

  let best = null;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const rel = path.join('src', entry.name).split(path.sep).join('/');
    const full = path.join(root, rel);
    const count = countDefaultExports(full);
    if (!best || count > best.count) best = { rel, count };
  }

  if (!best || best.count === 0) {
    warnings.push('No components directory with default-exporting .tsx files found.');
    return {
      componentsDir: DEFAULTS.componentsDir,
      componentsExclude: DEFAULTS.componentsExclude,
    };
  }

  return {
    componentsDir: best.rel,
    componentsExclude: [`${best.rel}/ui`],
  };
}

function pathExists(relPath) {
  return fs.existsSync(path.join(root, relPath));
}

function resolveFreePath(base, suffix = '') {
  let candidate = `${base}${suffix}`;
  let n = 2;
  while (pathExists(candidate)) {
    candidate = `${base}${suffix}-${n}`;
    n += 1;
  }
  return candidate;
}

function detectIterationsDir() {
  const full = path.join(root, DEFAULTS.iterationsDir);
  if (!fs.existsSync(full)) return DEFAULTS.iterationsDir;
  if (!fs.statSync(full).isDirectory()) {
    return resolveFreePath(DEFAULTS.iterationsDir, '-scratch');
  }
  return DEFAULTS.iterationsDir;
}

function detectMountPath() {
  const reserved = new Set(['/api', '/assets', '/src', '/public', '/@vite', '/@react-refresh']);
  if (!reserved.has(DEFAULTS.mountPath)) return DEFAULTS.mountPath;
  return resolveFreePath(DEFAULTS.mountPath, '-alt').replace(/^\//, '/');
}

function ensureGitignore(iterationsDir) {
  const gitignorePath = path.join(root, '.gitignore');
  const line = iterationsDir;
  if (!fs.existsSync(gitignorePath)) {
    fs.writeFileSync(gitignorePath, `${line}\n`);
    return;
  }
  const content = fs.readFileSync(gitignorePath, 'utf8');
  if (content.split('\n').some((l) => l.trim() === line)) return;
  fs.appendFileSync(gitignorePath, `\n${line}\n`);
}

function runInit() {
  const alias = detectAlias();
  ensureViteAlias(alias);
  const themeCssPath = detectThemeCss();
  const { componentsDir, componentsExclude } = detectComponentsDir();
  const iterationsDir = detectIterationsDir();
  const mountPath = detectMountPath();

  const config = {
    componentsDir,
    componentsExclude,
    themeCssPath,
    iterationsDir,
    alias,
    mountPath,
  };

  const outDir = path.join(root, 'src/playground');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const outFile = path.join(outDir, 'playground.config.json');
  fs.writeFileSync(outFile, `${JSON.stringify(config, null, 2)}\n`);

  ensureGitignore(iterationsDir);

  console.log(`Wrote ${path.relative(root, outFile)}`);
  for (const warning of warnings) console.warn(`warn: ${warning}`);
  console.log(`mount path: ${mountPath}`);
  console.log(`iterations: ${iterationsDir}`);
}

runInit();
