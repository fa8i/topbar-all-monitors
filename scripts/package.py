"""Build installable release assets from a single source tree."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
src = root / 'topbar-all-monitors@fa8i.github.io'
dist = root / 'dist'
dist.mkdir(exist_ok=True)
metadata = json.loads((src / 'metadata.json').read_text())
versions = metadata['shell-version']
if metadata['uuid'] != src.name or {'version', 'version-name'} & metadata.keys():
    raise SystemExit('Check UUID and leave submission numbering to GNOME Extensions')
if not versions or len(set(versions)) != len(versions) or not all(v.isdecimal() for v in versions):
    raise SystemExit('Expected unique Shell major version strings')

files = {name: (src / name).read_bytes() for name in ('extension.js', 'panel.js', 'stylesheet.css')}
checksums = []
for target in [None, *versions]:
    suffix = f'-gnome{target}' if target else ''
    path = dist / f'{src.name}{suffix}.zip'
    manifest = {**metadata, 'shell-version': [target] if target else versions}
    files['metadata.json'] = (json.dumps(manifest, indent=2) + '\n').encode()
    with ZipFile(path, 'w') as archive:
        for name, data in files.items():
            entry = ZipInfo(name)
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED)
    with ZipFile(path) as archive:
        if archive.testzip() or {n: archive.read(n) for n in archive.namelist()} != files:
            raise SystemExit(f'Invalid archive: {path}')
    checksums.append(f'{sha256(path.read_bytes()).hexdigest()}  {path.name}\n')
    print(path)
(dist / 'SHA256SUMS').write_text(''.join(checksums))
