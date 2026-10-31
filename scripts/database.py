"""RailAtlas authoritative records -> backwards-compatible, deterministic database.
Standard library only. No network requests and no mutation while validating.
"""
from pathlib import Path
import collections
import hashlib
import json
import math
import re
import unicodedata
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')

class DataError(ValueError):
    pass

def read_json(path):
    def unique(pairs):
        obj = {}
        for k, v in pairs:
            if k in obj:
                raise DataError(f'{path}: duplicate JSON key {k}')
            obj[k] = v
        return obj
    def finite_float(value):
        number = float(value)
        if not math.isfinite(number):
            raise DataError(f'{path}: non-finite numeric value {value}')
        return number
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'), object_pairs_hook=unique, parse_float=finite_float,
                          parse_constant=lambda x: (_ for _ in ()).throw(DataError(f'non-finite number: {x}')))
    except (ValueError, OSError) as e:
        raise DataError(f'{path}: {e}') from e

def dump(value):
    return json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n'

def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()).hexdigest()

def normalized(value):
    return re.sub(r'[\W_]+', '', unicodedata.normalize('NFKC', value).casefold())

def need(condition, message):
    if not condition:
        raise DataError(message)

def text(value):
    return isinstance(value, str) and bool(value.strip())

def url(value, empty=False):
    if value == '' and empty:
        return True
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme in ('http', 'https') and bool(parsed.netloc) and not parsed.username and not parsed.password

def ordered(items, original):
    rank = {v: i for i, v in enumerate(original)}
    return sorted(items, key=lambda x: (rank.get(x['s'], len(rank)), x['s']))

def assemble(root=ROOT):
    root = Path(root)
    catalog = read_json(root / 'data/catalog.json')
    need(isinstance(catalog, dict) and 'models' not in catalog and 'series' not in catalog, 'catalog must not contain models or series')
    lock = read_json(root / 'config/identity-lock.json')
    baseline = read_json(root / 'tests/fixtures/baseline-data.json')
    base_by = {m['s']: m for m in baseline['models']}
    folder = root / 'data/vehicles'
    files = sorted(folder.glob('*.json'))
    need(len(files) == len(list(folder.rglob('*.json'))), 'vehicle JSON must be directly inside data/vehicles')
    need(files, 'no vehicle records')
    records = []
    registries = {'countries': 'c', 'manufacturers': 's', 'operators': 's', 'categories': 's', 'specDefs': 'k'}
    maps = {}
    for key, idkey in registries.items():
        need(isinstance(catalog.get(key), list), f'catalog.{key} must be array')
        maps[key] = {}
        for entry in catalog[key]:
            need(isinstance(entry, dict) and text(entry.get(idkey)), f'invalid {key} entry')
            need(entry[idkey] not in maps[key], f'duplicate {key} ID {entry[idkey]}')
            maps[key][entry[idkey]] = entry
    for path in files:
        need(not path.is_symlink(), f'{path}: symlink records forbidden')
        r = read_json(path)
        need(isinstance(r, dict) and r.get('schemaVersion') == 1, f'{path}: unsupported schemaVersion')
        need(isinstance(r.get('model'), dict) and isinstance(r.get('series'), dict), f'{path}: model and series required')
        m, s = r['model'], r['series']
        mid = m.get('s')
        need(isinstance(mid, str) and SLUG.fullmatch(mid), f'{path}: invalid stable ID')
        need(path.name == mid + '.json', f'{path}: filename must match model.s ({mid})')
        need(s.get('s') == mid == m.get('sr') and s.get('ms') == [mid], f'{mid}: model/series identity mismatch')
        # Local registry contributions allow new countries, manufacturers and specs without shared-file edits.
        entities = r.get('entities', {})
        need(isinstance(entities, dict) and set(entities) <= set(registries), f'{mid}: invalid entities')
        for key, entries in entities.items():
            need(isinstance(entries, list), f'{mid}: entities.{key} must be array')
            for entry in entries:
                idkey = registries[key]
                need(isinstance(entry, dict) and text(entry.get(idkey)), f'{mid}: invalid {key} contribution')
                eid = entry[idkey]
                if eid in maps[key]:
                    need(maps[key][eid] == entry, f'{mid}: conflicting {key} definition {eid}')
                else:
                    maps[key][eid] = entry
                    catalog[key].append(entry)
        records.append(r)
    for key, entries in maps.items():
        for eid, entry in entries.items():
            need(text(entry.get('n')), f'{key}.{eid}: name required')
            if key == 'categories':
                need(entry.get('t') in ('emu','loco_electric','loco_diesel','loco_steam','coach','wagon','other'), f'{eid}: invalid category type')
            if key == 'specDefs':
                need(entry.get('t') in ('number','text') and text(entry.get('g')) and isinstance(entry.get('u'),str), f'{eid}: invalid spec definition')
    models, series, warnings = [], [], []
    ids = set()
    identity_names = collections.defaultdict(set)
    primary_names = collections.defaultdict(set)
    shared_aliases = {normalized(v) for v in read_json(root/'config/shared-aliases.json')['aliases']}
    baseline_names = collections.defaultdict(set)
    for m in baseline['models']:
        for v in [m['s'], m['c'], m['n'], m.get('e','')] + m.get('al', []):
            if v: baseline_names[normalized(v)].add(m['s'])
    for r in records:
        m, s = r['model'], r['series']; mid = m['s']
        need(mid not in ids, f'duplicate ID {mid}'); ids.add(mid)
        for key in ('c','n','e','cat','pw','st','sr','sm','ov'):
            need(text(m.get(key)), f'{mid}: required model.{key}')
        for key in ('ct','mf','op','al','md','sc','rel'):
            need(isinstance(m.get(key), list), f'{mid}: model.{key} must be array')
        need(isinstance(m.get('sp'), dict), f'{mid}: sp must be object')
        for key in ('n','e','cn','cat','sm'):
            need(text(s.get(key)), f'{mid}: required series.{key}')
        need(isinstance(s.get('ft'), bool), f'{mid}: series.ft must be boolean')
        need(m['cat'] in maps['categories'], f'{mid}: unknown category {m["cat"]}')
        need(m['pw'] in ('electric','diesel','steam','unpowered','hybrid','battery','hydrogen','other'), f'{mid}: invalid power')
        need(m['st'] in ('in_service','limited','under_development','retired','preserved'), f'{mid}: invalid status')
        manufacturer_unknown = m['cat'] == 'freight-wagon' and m.get('manufacturerStatus') == 'unidentified'
        need(m['ct'] and (m['mf'] or manufacturer_unknown) and m['op'], f'{mid}: country/manufacturer/operator required')
        for c in m['ct']:
            need(isinstance(c,list) and len(c)>=1 and c[0] in maps['countries'], f'{mid}: unknown country {c}')
        for mf in m['mf']:
            need(isinstance(mf,list) and len(mf)>=3 and mf[0] in maps['manufacturers'] and text(mf[1]), f'{mid}: invalid manufacturer {mf}')
        operator_refs = set(maps['operators']) | {o['n'] for o in maps['operators'].values()}
        for op in m['op']:
            need(isinstance(op,list) and len(op)>=1 and text(op[0]) and op[0] in operator_refs, f'{mid}: unknown operator; register it in entities.operators')
        for alias in m['al']:
            need(text(alias), f'{mid}: invalid alias')
        for value in [mid, m['c'], m['n'], m['e']]:
            primary_names[normalized(value)].add(mid)
        for value in [mid, m['c'], m['n'], m['e']] + m['al']:
            identity_names[normalized(value)].add(mid)
        for key, value in m['sp'].items():
            need(key in maps['specDefs'], f'{mid}: unknown parameter {key}; add entities.specDefs')
            need(isinstance(value,list) and len(value)>=1 and (value[0] is None or isinstance(value[0],(str,int,float))) and not isinstance(value[0],bool), f'{mid}: invalid parameter {key}')
        for source in m['sc']:
            need(isinstance(source,list) and len(source)>=3 and text(source[0]) and text(source[1]) and url(source[2], empty=mid in base_by and source in base_by[mid]['sc']), f'{mid}: invalid source {source}')
            if not source[2]: warnings.append(f'{mid}: printed source without URL: {source[0]}')
        need(m['sc'], f'{mid}: sources required')
        if mid not in base_by:
            need(any(url(sc[2]) for sc in m['sc']), f'{mid}: new record requires verifiable URL')
        for photo in m['md']:
            need(isinstance(photo,list) and len(photo)>=9, f'{mid}: invalid media tuple')
            need(all(url(photo[i]) for i in (0,1,5,6)) and all(text(photo[i]) for i in (2,3,4,8)), f'{mid}: photo URL/credit/license required')
        if mid not in base_by:
            pending_media = m.get('mediaStatus', {})
            allow_pending = (m['st'] == 'under_development' and isinstance(pending_media, dict) and
                             pending_media.get('state') == 'not_available' and text(pending_media.get('reason')))
            need(m['md'] or allow_pending, f'{mid}: new vehicle requires a licensed photo or an explicit pre-service media gap')
        if not m['md']: warnings.append(f'{mid}: no licensed photo yet')
        for key in ('ct','cu'):
            need(s.get(key) is None or url(s.get(key)), f'{mid}: invalid series.{key}')
        expected = m['md'][0] if m['md'] else None
        need(s.get('ct') == ((expected[1] or expected[0]) if expected else None) and s.get('cu') == (expected[0] if expected else None), f'{mid}: cover must match first photo')
        for key in ('rel',):
            need(all(text(v) for v in m[key]), f'{mid}: invalid relation')
        if 'i18n' in m:
            need(isinstance(m['i18n'],dict) and all(isinstance(v,dict) for v in m['i18n'].values()), f'{mid}: invalid i18n')
        need(isinstance(m.get('specSources',{}),dict), f'{mid}: specSources must be object')
        for key, refs in m.get('specSources',{}).items():
            need(key in m['sp'] and isinstance(refs,list) and refs and all(url(u) and u in [sc[2] for sc in m['sc']] for u in refs), f'{mid}: invalid specSources.{key}')
        if mid in base_by:
            changed = [k for k,v in m['sp'].items() if base_by[mid]['sp'].get(k) != v]
            for key in changed:
                need(key in m.get('specSources',{}), f'{mid}: changed parameter requires specSources.{key}')
        else:
            for key,value in m['sp'].items():
                if value[0] is not None and value[0] != '':
                    need(key in m.get('specSources',{}), f'{mid}: new parameter requires specSources.{key}')
        models.append(m); series.append(s)
    need(set(lock['modelOrder']) <= ids, 'existing vehicle deleted or stable ID changed')
    for field in ('c','n','e'):
        unique = {}
        for m in models:
            key = normalized(m[field])
            need(key not in unique, f'duplicate {field}: {m[field]} ({unique.get(key)}, {m["s"]})')
            unique[key] = m['s']
    for name, owners in identity_names.items():
        if len(owners)>1:
            if name in shared_aliases and name not in primary_names:
                warnings.append(f'shared brand/family alias {name}: {sorted(owners)}')
            else:
                need(owners <= baseline_names.get(name,set()), f'duplicate name/code/alias {name}: {sorted(owners)}')
    for m in models:
        need(set(m['rel']) <= ids, f'{m["s"]}: dangling related vehicle {set(m["rel"])-ids}')
    for family in catalog.get('families',[]):
        need(set(family['ms']) <= ids, f'{family["s"]}: dangling family member')
    for old, members in catalog.get('legacySeries',{}).items():
        need(members and set(members) <= ids, f'{old}: dangling legacy URL target')
    family_ids = {f['s'] for f in catalog.get('families',[])}
    for s in series:
        need(not s.get('family') or s['family'] in ids | family_ids, f'{s["s"]}: unknown family')
    catalog['series'] = ordered(series, lock['seriesOrder'])
    catalog['models'] = ordered(models, lock['modelOrder'])
    report = {'models':len(models),'series':len(series),'photos':sum(len(m['md']) for m in models),
              'sources':sum(len(m['sc']) for m in models),'parameters':sum(len(m['sp']) for m in models),
              'dataDigest':digest(catalog),'warnings':warnings}
    return catalog, report

def write_aggregate(root=ROOT):
    root = Path(root)
    data, report = assemble(root)
    # Validate everything before writing. Replace files atomically.
    for name, value in [('data.json', data), ('reports/validation.json', report)]:
        path = root / name; path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(path.suffix + '.tmp')
        tmp.write_text(dump(value), encoding='utf-8'); tmp.replace(path)
    return data, report

if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['validate','aggregate','migration-check'])
    args = parser.parse_args()
    try:
        data, report = write_aggregate() if args.command == 'aggregate' else assemble()
        if args.command == 'migration-check':
            need(digest(data) == digest(read_json(ROOT/'tests/fixtures/baseline-data.json')), 'migration differs from original data, including field types or array order')
            print('PASS: recursive equality of every original field, array order, ID, URL and source')
        print(json.dumps(report, ensure_ascii=False, indent=2))
    except (DataError, KeyError, TypeError, AttributeError) as e:
        raise SystemExit(f'VALIDATION FAILED: {e}')
