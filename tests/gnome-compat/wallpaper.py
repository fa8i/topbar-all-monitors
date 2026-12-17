"""Create a high-contrast PNG test input, using only the standard library."""
from pathlib import Path
import struct
import sys
import zlib

width, height = 1920, 1080
palette = [(20, 55, 130), (245, 180, 30), (30, 190, 160), (180, 40, 100)]
rows = bytearray()
for y in range(height):
    rows.append(0)
    for x in range(width):
        rows.extend(palette[((x // 24) + (y // 24)) % len(palette)])


def chunk(kind, data):
    return (struct.pack('!I', len(data)) + kind + data
            + struct.pack('!I', zlib.crc32(kind + data)))


Path(sys.argv[1]).write_bytes(
    b'\x89PNG\r\n\x1a\n'
    + chunk(b'IHDR', struct.pack('!2I5B', width, height, 8, 2, 0, 0, 0))
    + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))
