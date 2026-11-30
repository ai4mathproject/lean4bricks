import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const gameOption = process.argv.indexOf('--game');
if (gameOption >= 0 && !process.argv[gameOption + 1]) throw new Error('--game requires a course directory');
const external = gameOption >= 0;
const game = external ? resolve(process.argv[gameOption + 1]) : root;
const output = join(game, 'dist');
const temp = await mkdtemp(join(game, '.static-build-'));
const site = join(temp, 'site');
const previous = join(temp, 'previous');

try {
  await mkdir(site);
  const files = ['index.html', 'main.js', 'proof.js', 'author.js', 'author.css', 'coi-serviceworker.js', '_headers', 'LICENSE'];
  const directories = ['ui', 'i18n', 'runtime', 'packs', 'assets'];
  await Promise.all([...files, ...directories].map(name =>
    cp(join(root, name), join(site, name), {recursive:true})));
  await cp(join(game, 'course'), join(site, 'course'), {recursive:true});
  if (external) {
    const config = JSON.parse(await readFile(join(game, 'game.json'), 'utf8'));
    if (!/^[a-z0-9_-]+$/.test(config.id) || typeof config.title !== 'string') throw new Error('Invalid game.json');
    const html = await readFile(join(root, 'index.html'), 'utf8');
    const title = config.title.replace(/[&<>]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;'})[ch]);
    await writeFile(join(site, 'index.html'), html.replace(/<title>[^<]*<\/title>/,
      () => '<meta name="lean4bricks-game" content="' + config.id + '">\n    <title>' + title + '</title>'));
    const localeData = join(site, 'i18n/courses/data');
    await rm(localeData, {recursive:true});
    await cp(join(game, 'i18n/courses/data'), localeData, {recursive:true});
    await cp(join(game, 'LICENSE'), join(site, 'LICENSE-course'));
  }

  // Replace the generated output only after the complete site has been assembled.
  let hadPrevious = true;
  try { await rename(output, previous); }
  catch (error) { if (error.code !== 'ENOENT') throw error; hadPrevious = false; }
  try { await rename(site, output); }
  catch (error) {
    if (hadPrevious) await rename(previous, output);
    throw error;
  }
  console.log('Static game ready in ' + output);
} finally {
  await rm(temp, {recursive:true, force:true});
}
