"""Import the two pinned courses and NNG's published gettext catalogs without network access.

python3 scripts/import-course-locales.py /path/to/NNG4 /path/to/lean4game-logic
"""
import ast
import json
import re
import subprocess
import sys
import textwrap
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'i18n/courses/data'
REVISIONS = ['6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37', '40ceec5f3ca5dce6cec2800b8f5e4927631ca2da']
LOCALES = ['de', 'fr', 'it', 'ko', 'pt-BR', 'ru', 'uk', 'zh']
NNG_IDS = dict(zip('Tutorial Addition Multiplication Power Implication AdvAddition LessOrEqual AdvMultiplication Algorithm'.split(),
                   'tutorial addition multiplication power implication advaddition less-or-equal advanced-multiplication algorithm'.split()))
# Lean strings use backslash-newline continuation; physical multiline strings are common.
QUOTED = r'"(?:[^"\\]|\\[\s\S])*"'
COMMAND = re.compile(r'^(?P<indent>[ \t]*(?:·[ \t]*)?)(?P<kind>Title|Introduction|Conclusion|Hint)\b'
                     r'(?P<opts>(?:\s*\(\s*(?:strict|hidden)\s*:=\s*(?:true|false)\s*\))*)\s*'
                     r'(?P<value>' + QUOTED + ')', re.M)


def unquote(raw):
    raw = re.sub(r'\\\r?\n[ \t]*', '', raw[1:-1])
    values = {'n': '\n', 't': '\t', 'r': '\r', '"': '"', '\\': '\\'}
    return re.sub(r'\\(.)', lambda m: values.get(m[1], m[0]), raw).strip()


def tidy(text):
    lines = text.strip().splitlines()
    if not lines:
        return ''
    # In indented tactic strings Lean's extractor strips continuation indentation.
    return lines[0] + ('\n' + textwrap.dedent('\n'.join(lines[1:])).rstrip() if len(lines) > 1 else '')


def display(text, is_hint):
    # Hint placeholders refer to the names in the author's recorded solution.
    text = re.sub(r'«\{([^{}]+)\}»', r'\1', text)
    return re.sub(r'(?<![\w\\])\{([\w\u2080-\u2089\'ₐ-ₜ]+)\}', r'\1', text) if is_hint else text


def msg_key(text):
    text = re.sub(r'«\{([^{}]+)\}»', r'{\1}', text)
    return ' '.join(text.split())


def extract_po(path):
    rows = []
    for block in re.split(r'\n\s*\n', path.read_text()):
        entry = {'id': '', 'str': '', 'slots': {}, 'fuzzy': False}
        active = last_slot = None
        for line in block.splitlines():
            if line.startswith('#~'):
                continue
            if line.startswith('#,') and 'fuzzy' in line.split(' ', 1)[-1].split(', '):
                entry['fuzzy'] = True
            slot = re.match(r'^#\. §(\d+): (.*)$', line)
            if slot:
                entry['slots'][slot[1]] = slot[2]
                last_slot = slot[1]
            elif last_slot is not None and line.startswith('#.'):
                entry['slots'][last_slot] += '\n' + line[2:].removeprefix(' ')
            else:
                last_slot = None
            assignment = re.match(r'^msg(id|str) (".*")$', line)
            if assignment:
                active = assignment[1]
                entry[active] = ast.literal_eval(assignment[2])
            elif active and line.startswith('"'):
                entry[active] += ast.literal_eval(line)
            elif line.startswith('#'):
                active = None
        if entry['id']:
            rows.append(entry)
    return rows


def expand(text, slots):
    return re.sub(r'§(\d+)', lambda m: slots.get(m[1], m[0]), text)


def protected_message(text):
    """Like lean-i18n, keep each occurrence's own code and maths out of translation."""
    parts, slots = [], {}
    i = 0
    while i < len(text):
        char = text[i]
        if char == '\\' and i+1 < len(text) and text[i+1] in '\\`$':
            i += 1
            char = text[i]
        elif char in '`$':
            end = i + 1
            while end < len(text) and text[end] == char and (char == '`' or end-i < 2):
                end += 1
            marker = text[i:end]
            finish = re.search(r'(?<!\\)' + re.escape(marker), text[end:])
            if finish:
                k = end + finish.end()
                slots[str(len(slots))] = text[i:k]
                parts.append('§' + str(len(slots)-1))
                i = k
                continue
        parts.append(('\\' if char in '\\§' else '') + char)
        i += 1
    return msg_key(''.join(parts)), slots


def language_catalog(root, tag):
    pot = extract_po(root / '.i18n/en/Game.pot')
    template_slots = {e['id']: e['slots'] for e in pot}
    published = json.loads((root / '.i18n' / tag / 'Game.json').read_text())
    out, patterns = {}, {}
    for row in extract_po(root / '.i18n' / tag / 'Game.po'):
        slots = row['slots'] or template_slots.get(row['id'], {})
        # The source and PO may have different revisions. Only an exact source
        # message (apart from whitespace) can supply a translation.
        translated = published.get(row['id']) if row['fuzzy'] else row['str']
        if not translated:
            continue
        if re.search(r'§\d+', row['id']):
            patterns[msg_key(row['id'])] = (translated, row['fuzzy'])
        key = msg_key(expand(row['id'], slots))
        value = expand(translated, slots)
        if re.search(r'§\d+', key + value):
            continue
        out[key] = (value, row['fuzzy'])
    return out, patterns


def strip_comments(source):
    """Blank comments while preserving strings, source offsets, and line numbers."""
    out = list(source)
    tokens = re.compile(QUOTED + r'|--[^\n]*|/-|-/')
    depth = 0
    i = 0
    while i < len(source):
        if depth:
            if source.startswith('/-', i):
                depth += 1
                out[i:i + 2] = '  '
                i += 2
            elif source.startswith('-/', i):
                depth -= 1
                out[i:i + 2] = '  '
                i += 2
            else:
                if source[i] != '\n':
                    out[i] = ' '
                i += 1
            continue
        m = tokens.search(source, i)
        if not m:
            break
        a, i = m.span()
        if m[0].startswith('--') or m[0] == '/-':
            if m[0] == '/-':
                depth = 1
            out[a:i] = ' ' * (i - a)
    return ''.join(out)


def clean_prefix(lines):
    return textwrap.dedent('\n'.join(line.rstrip() for line in lines if line.strip())).strip()


def active_prefix(before, hint_indent):
    """Branch evaluates an alternative and then discards it on dedent."""
    lines = before.splitlines() + [hint_indent + '__current_hint__']
    retained = []
    i = 0
    while i < len(lines) - 1:
        line = lines[i]
        branch = re.fullmatch(r'([ \t]*(?:·[ \t]+)?)Branch\s*', line)
        if branch:
            column = len(branch[1].expandtabs())
            j = i + 1
            while j < len(lines):
                other = lines[j].expandtabs()
                if other.strip() and len(other)-len(other.lstrip()) <= column:
                    break
                j += 1
            if j < len(lines):
                if '·' in branch[1]:
                    retained.append(branch[1].rstrip())
                i = j
                continue
        retained.append(line)
        i += 1
    return clean_prefix(retained + [hint_indent])


def lesson_fields(path, ref):
    original = path.read_text()
    clean = strip_comments(original)
    found = list(COMMAND.finditer(clean))
    # Commands appearing in narrative strings and string examples must not
    # become lesson metadata. Keep only matches whose quote is a lexical token.
    quotes = {m.start() for m in re.finditer(QUOTED, clean)}
    found = [m for m in found if m.start('value') in quotes]
    statement = re.search(r'^Statement\b[\s\S]*?:=\s*by\b', clean, re.M)
    result = {'hints': []}
    texts = {}
    for m in found:
        kind = m['kind'].lower()
        value = tidy(unquote(m['value']))
        if kind == 'hint':
            if not statement or m.start() <= statement.end():
                continue
            before = list(clean[statement.end():m.start()])
            for earlier in found:
                if earlier['kind'] != 'Hint' or earlier.start() <= statement.end() or earlier.end() > m.start():
                    continue
                lo = earlier.start('kind') - statement.end()
                hi = earlier.end() - statement.end()
                before[lo:hi] = ''.join('\n' if c == '\n' else ' ' for c in before[lo:hi])
            prefix = active_prefix(''.join(before), m['indent'])
            key = ref + '.hint.' + str(len(result['hints']) + 1)
            result['hints'].append({'key': key, 'line': original.count('\n', 0, m.start('kind')) + 1,
                                    'after': prefix, 'hidden': bool(re.search(r'hidden\s*:=\s*true', m['opts']))})
        else:
            key = ref + '.' + ('intro' if kind == 'introduction' else kind)
            result['intro' if kind == 'introduction' else kind] = key
        texts[key] = value
    if statement:
        before = original[:statement.start()].rstrip()
        start = before.rfind('/--')
        if start >= 0 and before.endswith('-/') and '-/' not in before[start:-2]:
            key = ref + '.description'
            result['description'] = key
            texts[key] = tidy(before[start + 3:-2])
    return result, texts


def write_json(name, value):
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n')


def rule_docs(path, game, records, all_text, lesson=None):
    source = path.read_text()
    for kind, ref in [('TacticDoc','tactics'),('TheoremDoc','theorems'),('DefinitionDoc','definitions')]:
        for match in re.finditer(r'^' + kind + r'\s+([^\s]+)',source,re.M):
            name = match[1].strip('«»').split('.')[-1].strip('«»')
            if name in ('sorry','xyzzy','xyzzyAxiom'):
                continue
            prior = source[:match.start()].rstrip()
            start = prior.rfind('/--')
            if start < 0 or not prior.endswith('-/') or '-/' in prior[start:-2]:
                continue
            key = game + '.doc.' + ref + '.' + name
            all_text.setdefault(key, tidy(prior[start+3:-2]))
            records[ref].setdefault(name,{})['key'] = key
    if lesson:
        clean = strip_comments(source)
        for kind, ref in [('NewTactic','tactics'),('NewTheorem','theorems'),('NewDefinition','definitions')]:
            for match in re.finditer(r'^' + kind + r'\b([^\n]*(?:\n[ \t]+[\w.«»][\w.«» \t]*)*)', clean, re.M):
                for token in re.findall(r'[\w.«»]+', match[1]):
                    name = token.split('.')[-1].strip('«»')
                    records[ref].setdefault(name,{}).setdefault('intro',lesson)


def main():
    roots = [Path(arg).resolve() for arg in sys.argv[1:]]
    if len(roots) != 2:
        sys.exit(__doc__)
    OUT.mkdir(parents=True, exist_ok=True)
    records = {'games': {}, 'worlds': {}, 'levels': {}, 'references': {}}
    all_text = {}
    for root, game, rev in zip(roots, ['nng', 'logic'], REVISIONS):
        actual = subprocess.check_output(['git', '-C', str(root), 'rev-parse', 'HEAD'], text=True).strip()
        if actual != rev:
            raise ValueError(f'{root}: expected {rev}, got {actual}')
        gamefile = root / 'Game.lean'
        metadata, texts = lesson_fields(gamefile, game)
        records['games'][game] = metadata
        all_text.update(texts)
        docs = {'tactics':{}, 'theorems':{}, 'definitions':{}}
        records['references'][game] = docs
        for file in sorted((root / 'Game/Doc').glob('*.lean')):
            rule_docs(file, game, docs, all_text)
        for world in re.findall(r'^import Game\.Levels\.(\w+)\s*$', gamefile.read_text(), re.M):
            world_id = NNG_IDS[world] if game == 'nng' else 'logic-' + re.sub('(Intro|Tactic)$', r'-\1', world).lower()
            file = root / 'Game/Levels' / (world + '.lean')
            metadata, texts = lesson_fields(file, world_id)
            records['worlds'][world_id] = {**metadata, 'game': game}
            all_text.update(texts)
            for i, name in enumerate(re.findall(r'^import Game\.Levels\.\w+\.(\w+)\s*$', file.read_text(), re.M), 1):
                ident = world_id + '-' + str(i)
                lesson_file = root / 'Game/Levels' / world / (name + '.lean')
                metadata, texts = lesson_fields(lesson_file, ident)
                declared = re.search(r'^Statement[ \t]+([\w.]+)\b', strip_comments(lesson_file.read_text()), re.M)
                if declared:
                    metadata['declared'] = declared[1].split('.')[-1]
                records['levels'][ident] = {**metadata, 'world': world_id}
                all_text.update(texts)
                rule_docs(lesson_file, game, docs, all_text, ident)
    write_json('structure.json', records)
    write_json('en.json', {'text': {k: display(v, '.hint.' in k) for k, v in all_text.items()}, 'review': []})
    for tag in LOCALES:
        messages, patterns = language_catalog(roots[0], tag)
        translations, review = {}, []
        for k, english in all_text.items():
            if k.startswith('logic'):
                continue
            match = messages.get(msg_key(english))
            pattern, slots = protected_message(english)
            template = patterns.get(pattern)
            if template:
                expanded = expand(template[0], slots)
                if not re.search(r'§\d+', expanded):
                    match = (expanded, template[1])
            if match:
                translations[k] = display(match[0], '.hint.' in k)
                if match[1]:
                    review.append(k)
        data = {'text': translations, 'review': review}
        if tag == 'zh':
            # Course-authored readings fill missing introductions in the inline reader.
            # Keep the upstream dictionaries and their provenance intact for source notes.
            readings = json.loads(Path(__file__).with_name('nng-reading-zh.json').read_text())
            data['readings'] = {k: v for k, v in readings.items() if k in all_text and k not in translations}
            edited = {}
            for filename in ('nng-lesson-zh.json', 'nng-reference-zh.json'):
                entries = json.loads(Path(__file__).with_name(filename).read_text())
                for key, text in entries.items():
                    if key not in all_text or key.startswith('logic') or key in edited or not text.strip():
                        raise ValueError(f'Invalid Chinese editorial entry in {filename}: {key}')
                    edited[key] = text
            data['editorial'] = edited
        write_json(tag + '.json', data)
        print(tag, len(translations), 'translated fields;', len(review), 'flagged for review')
    print(len(records['worlds']), 'worlds;', len(records['levels']), 'levels;', len(all_text), 'source fields')


if __name__ == '__main__':
    main()
