from pathlib import Path
import json
root = Path(__file__).resolve().parent
data = json.loads((root / 'data.json').read_text())
html = (root / 'template.html').read_text()
html = html.replace('{{RA_STYLE}}', (root / 'styles.css').read_text())
html = html.replace('{{RA_DATA}}', json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/'))
html = html.replace('{{RA_APP}}', (root / 'app.js').read_text())
destination = root / 'dist' / 'index.html'
destination.parent.mkdir(exist_ok=True)
destination.write_text(html)
print(destination)
