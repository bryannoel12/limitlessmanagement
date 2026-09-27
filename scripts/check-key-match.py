import base64
import hashlib
import sqlite3
from pathlib import Path

db = Path(r"C:\Users\boaky\AppData\Roaming\com.limitless.admin\admin.db")
school = Path(r"c:\Users\boaky\Downloads\LimitlessManagement\school-app\src-tauri\public.key").read_bytes()
proj_priv = Path(r"c:\Users\boaky\Downloads\LimitlessManagement\keys\private.key").read_bytes()

conn = sqlite3.connect(db)
row = conn.execute("SELECT value FROM settings WHERE key = 'signing_key'").fetchone()
print("has signing_key:", row is not None)
if not row:
    raise SystemExit(0)

sk = base64.b64decode(row[0])
print("sk len", len(sk))
print("admin sk == project private.key:", sk == proj_priv)
print("school pub sha", hashlib.sha256(school).hexdigest()[:16])

try:
    from nacl.signing import SigningKey

    vk = bytes(SigningKey(sk).verify_key)
    print("derived pub sha", hashlib.sha256(vk).hexdigest()[:16])
    print("MATCH" if vk == school else "MISMATCH")
except Exception as e:
    print("nacl:", e)
    # fallback: if private matches project, public should match
    if sk == proj_priv:
        print("MATCH via private.key identity")
    else:
        print("Need nacl to verify; private keys differ")
