"""Package a local release. Deployment requires a separate, explicitly authorized workflow."""
import hashlib
import json
import subprocess
import zipfile
from pathlib import Path
from database import ROOT, dump
from workflow import git, clean, require
require(git('branch','--show-current')=='main','Package releases from main only')
clean(ROOT)
subprocess.run(['python3','build.py'],cwd=ROOT,check=True)
sha=subprocess.check_output(['git','rev-parse','--short=12','HEAD'],cwd=ROOT,text=True).strip()
folder=ROOT/'releases';folder.mkdir(exist_ok=True)
path=folder/f'railatlas-{sha}.zip'
with zipfile.ZipFile(path,'x',compression=zipfile.ZIP_DEFLATED) as archive:
    for name in ('index.html','data.json','manifest.json'):
        archive.write(ROOT/'dist'/name,name)
path.with_suffix('.sha256').write_text(hashlib.sha256(path.read_bytes()).hexdigest()+'  '+path.name+'\n')
print(f'Local release only: {path}. Not uploaded or deployed.')
