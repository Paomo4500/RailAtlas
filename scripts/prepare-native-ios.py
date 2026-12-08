"""Build the native iOS data resource directly from the authoritative vehicle records.
No HTML, CSS, JavaScript, Node, Capacitor or website build is involved.
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.database import assemble, dump, ROOT

def prepare():
    data, report = assemble()
    output = ROOT / 'ios/App/App/NativeData/catalog.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.tmp')
    temporary.write_text(dump(data), encoding='utf-8')
    temporary.replace(output)
    print(f'Native iOS data: {report["models"]} vehicles, {report["photos"]} licensed photo references')

if __name__ == '__main__':
    prepare()
