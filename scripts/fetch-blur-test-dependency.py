#!/usr/bin/env python3
"""Fetch the pinned official Blur My Shell package for isolated tests."""
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import urllib.request
import zipfile

URL = "https://extensions.gnome.org/download-extension/blur-my-shell@aunetx.shell-extension.zip?version_tag=80151"
SHA256 = "7e4a3474bc8a4771abab1c13c2e1c6db6e73ece532ee00714042f39ec94bde4e"
root = Path(__file__).resolve().parent.parent / "artifacts/test-deps"
data = urllib.request.urlopen(URL, timeout=60).read()
if hashlib.sha256(data).hexdigest() != SHA256:
    raise SystemExit("Unexpected Blur My Shell package hash; refusing to extract")
root.mkdir(parents=True, exist_ok=True)
target = root / "blur-my-shell-80"
with zipfile.ZipFile(io.BytesIO(data)) as archive:
    metadata = json.loads(archive.read("metadata.json"))
    assert metadata["uuid"] == "blur-my-shell@aunetx" and metadata["version"] == 80
    for name in archive.namelist():
        path = PurePosixPath(name)
        if path.is_absolute() or ".." in path.parts:
            raise SystemExit(f"Invalid archive path: {name}")
    archive.extractall(target)
(root / "blur-my-shell-80.zip").write_bytes(data)
(root / "blur-source.json").write_text(json.dumps(
    {"url": URL, "sha256": SHA256, "metadata": metadata}, indent=2) + "\n")
print(target)
