import { exportCourse } from './export-course.mjs';
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const gameOption = process.argv.indexOf('--game');
if (gameOption >= 0 && !process.argv[gameOption + 1]) throw new Error('--game requires a course directory');
const external = gameOption >= 0;
const game = external ? resolve(process.argv[gameOption + 1]) : root;
const config = external ? JSON.parse(await readFile(join(game, 'game.json'), 'utf8')) : {};
if (config.inlineCourse && config.leanCourse) throw new Error('Pick one course format');
if (config.leanCourse) await exportCourse(game);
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
    if (!/^[a-z0-9_-]+$/.test(config.id) || typeof config.title !== 'string') throw new Error('Invalid game.json');
    const html = await readFile(join(root, 'index.html'), 'utf8');
    const title = config.title.replace(/[&<>]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;'})[ch]);
    await writeFile(join(site, 'index.html'), html.replace(/<title>[^<]*<\/title>/,
      () => '<meta name="lean4bricks-game" content="' + config.id + '">\n    <title>' + title + '</title>'));
    if (config.leanCourse) {
      await writeFile(join(site,'course/levels.js'), "export {levels} from './compiled.mjs';\n");
      await writeFile(join(site,'course/sources.js'), "export {sourceByLevel} from './compiled.mjs';\n");
    }
    if (config.inlineCourse) {
      // Lesson text and Lean definitions are in course/levels.js. There is no
      // upstream-source index or bundled prefix belonging to these lessons.
      await writeFile(join(site,'course/sources.js'), 'export const sourceByLevel = new Map();\n', {flag:'wx'})
        .catch(error => {if (error.code !== 'EEXIST') throw error;});
      await rm(join(site,'packs'), {recursive:true});
      await mkdir(join(site,'packs'));
      await writeFile(join(site,'packs/catalog.mjs'), 'export const catalog = {packs:[]};\n');
    }
    const localeData = join(site, 'i18n/courses/data');
    await rm(localeData, {recursive:true});
    try {
      await cp(join(game, 'i18n/courses/data'), localeData, {recursive:true});
    } catch (error) {
      if ((!config.leanCourse && !config.inlineCourse) || error.code !== 'ENOENT') throw error;
      // An original course can use the Lean-authored lesson text directly.
      await mkdir(localeData,{recursive:true});
      await writeFile(join(localeData,'structure.json'), JSON.stringify({levels:{},worlds:{},games:{},references:{}}));
      for (const lang of ['de','en','fr','it','ko','pt-BR','ru','uk','zh']) {
        await writeFile(join(localeData,lang+'.json'),'{"text":{},"review":[]}');
      }
    }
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
