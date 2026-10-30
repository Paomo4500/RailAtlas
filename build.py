"""Local build only. Never publishes or writes to any previous RailAtlas directory."""
from pathlib import Path
import hashlib
import json
import subprocess
import sys
from scripts.database import ROOT, dump, read_json, write_aggregate

def build(root=ROOT):
    root = Path(root)
    branch = subprocess.check_output(['git','branch','--show-current'],cwd=root,text=True).strip()
    agent_branches = {role['branch'] for role in read_json(root/'config/agents.json')['agents'].values() if role['mode'] != 'frontend'}
    if branch in agent_branches:
        raise PermissionError('Data-agent worktrees cannot build HTML. Ask the integration owner to merge and build in main.')
    data, report = write_aggregate(root)
    for args in [('node','--check','app.js'), ('node','check.mjs'), ('node','tests/ui-logic.mjs')]:
        subprocess.run(args, cwd=root, check=True)
    html = (root/'template.html').read_text(encoding='utf-8')
    for key, value in {
        '{{MODEL_COUNT}}': str(len(data['models'])),
        '{{RA_STYLE}}': (root/'styles.css').read_text(encoding='utf-8'),
        '{{RA_DATA}}': json.dumps(data, ensure_ascii=False, separators=(',',':')).replace('</','<\\/'),
        '{{RA_APP}}': (root/'app.js').read_text(encoding='utf-8'),
    }.items():
        html = html.replace(key, value)
    if any(token in html for token in ('{{RA_STYLE}}','{{RA_DATA}}','{{RA_APP}}','{{MODEL_COUNT}}')):
        raise ValueError('unexpanded template token')
    destination = root/'dist'; destination.mkdir(exist_ok=True)
    # HTML is written only after validation and functional checks pass.
    for name, content in [('index.html', html), ('data.json', dump(data))]:
        tmp = destination/(name+'.tmp'); tmp.write_text(content, encoding='utf-8'); tmp.replace(destination/name)
    manifest = {'schemaVersion':1,'version':data['site']['version'], 'models':report['models'],
                'dataDigest':report['dataDigest'], 'sha256':{name:hashlib.sha256((destination/name).read_bytes()).hexdigest() for name in ('index.html','data.json')}}
    (destination/'manifest.json').write_text(dump(manifest),encoding='utf-8')
    print(f'BUILD PASS: {report["models"]} vehicles, {report["photos"]} photos -> {destination}/index.html')

if __name__ == '__main__':
    try:
        build()
    except Exception as e:
        print(f'BUILD FAILED (not published): {e}',file=sys.stderr);sys.exit(1)
