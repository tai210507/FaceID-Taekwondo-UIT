"""Export the legacy app's Face ID registry for `convex import`.

Run once, by a club manager, from the legacy app's APP_WINDOWS folder (it needs that folder's
cloud_public_config.json and Python modules):

  cd D:/path/to/FaceID-Taekwondo-UIT/APP_WINDOWS
  py -3 path/to/tku-face-id/tools/legacy-export/export_members.py members.jsonl

It logs in through the legacy Supabase gateway, downloads the encrypted cloud snapshot, decrypts it with the
session's vault key, and writes one JSON object per member. Then, from tku-face-id/packages/backend:

  bunx convex import --table members --append members.jsonl

Offline, from a Supabase table export of tk_face_state (faceid_current.csv) and the gateway's
FACEID_DATA_KEY_B64 secret in the environment (needs only `pip install cryptography`):

  py -3 export_members.py members.jsonl faceid_current.csv

The output holds biometric data in plaintext. Keep it off shared drives and delete it after the import.
"""
import base64
import csv
import getpass
import json
import os
import sys
from pathlib import Path

AAD = b"FaceID-Taekwondo-UIT/authorized-user-v4"  # must match gateway_sync.AAD


def write_members(out_path, registry, version):
    with open(out_path, "w", encoding="utf-8") as out:
        for student_id, person in sorted(registry.items()):
            out.write(json.dumps({
                "studentId": str(student_id),
                "name": str(person["name"]).strip(),
                "embeddings": [[float(v) for v in sample] for sample in person["features"]],
                "updatedBy": "legacy-import",
            }, ensure_ascii=False) + "\n")
    print(f"Đã xuất {len(registry)} Face ID (bản cloud version {version}) vào {out_path}")


def main_offline(out_path, csv_path):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    key = base64.b64decode(os.environ["FACEID_DATA_KEY_B64"], validate=True)
    csv.field_size_limit(sys.maxsize)
    with open(csv_path, encoding="utf-8", newline="") as f:
        row = max(csv.DictReader(f), key=lambda r: int(r["version"]))
    blob = json.loads(row["ciphertext"])
    if blob.get("format") != "faceid-encrypted-snapshot" or blob.get("version") != 2:
        raise SystemExit("Bản mã hóa không phải định dạng V4.")
    payload = json.loads(AESGCM(key).decrypt(
        base64.b64decode(blob["nonce"]), base64.b64decode(blob["ciphertext"]), AAD))
    write_members(out_path, payload["registry"], row["version"])


def main(out_path):
    sys.path.insert(0, str(Path.cwd()))
    from gateway_client import Gateway
    from gateway_sync import decrypt_v4

    gateway = Gateway(Path.cwd())
    gateway.login(input("Email quản lý: ").strip(), getpass.getpass("Mật khẩu: "))
    if not gateway.is_manager:
        raise SystemExit("Cần tài khoản quản lý để xuất Face ID.")
    snapshot = gateway.get_snapshot()
    registry = decrypt_v4(snapshot["ciphertext"], gateway.vault_key) if snapshot.get("ciphertext") else {}
    write_members(out_path, registry, snapshot.get("version"))
    gateway.logout()


if __name__ == "__main__":
    if len(sys.argv) > 2:
        main_offline(sys.argv[1], sys.argv[2])
    else:
        main(sys.argv[1] if len(sys.argv) > 1 else "members.jsonl")
