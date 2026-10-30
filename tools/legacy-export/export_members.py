"""Export the legacy app's Face ID registry for `convex import`.

Run once, by a club manager, from the legacy app's APP_WINDOWS folder (it needs that folder's
cloud_public_config.json and Python modules):

  cd D:/path/to/FaceID-Taekwondo-UIT/APP_WINDOWS
  py -3 path/to/tku-face-id/tools/legacy-export/export_members.py members.jsonl

It logs in through the legacy Supabase gateway, downloads the encrypted cloud snapshot, decrypts it with the
session's vault key, and writes one JSON object per member. Then, from tku-face-id/packages/backend:

  bunx convex import --table members --append members.jsonl

The output holds biometric data in plaintext. Keep it off shared drives and delete it after the import.
"""
import getpass
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from gateway_client import Gateway  # noqa: E402
from gateway_sync import decrypt_v4  # noqa: E402


def main(out_path):
    gateway = Gateway(Path.cwd())
    gateway.login(input("Email quản lý: ").strip(), getpass.getpass("Mật khẩu: "))
    if not gateway.is_manager:
        raise SystemExit("Cần tài khoản quản lý để xuất Face ID.")
    snapshot = gateway.get_snapshot()
    registry = decrypt_v4(snapshot["ciphertext"], gateway.vault_key) if snapshot.get("ciphertext") else {}
    with open(out_path, "w", encoding="utf-8") as out:
        for student_id, person in sorted(registry.items()):
            out.write(json.dumps({
                "studentId": str(student_id),
                "name": str(person["name"]).strip(),
                "embeddings": [[float(v) for v in sample] for sample in person["features"]],
                "updatedBy": "legacy-import",
            }, ensure_ascii=False) + "\n")
    print(f"Đã xuất {len(registry)} Face ID (bản cloud version {snapshot.get('version')}) vào {out_path}")
    gateway.logout()


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "members.jsonl")
