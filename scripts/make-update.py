#!/usr/bin/env python3
"""
Builds the differential update files for an SSE Connect release:

  <out>/sse-connect-v<new>-from-<old>.patch   small bsdiff patch from each of the last few releases
  <out>/sse-connect-update.json               manifest read by the app and sse-apk website

Every patch is verified before being kept: the new APK is reconstructed from old APK + patch
and its SHA-256 must match the real new APK. Any patch >= 90% of full APK size or failing
verification is dropped so users fall back cleanly to the full APK.
"""
import argparse
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bsdiff40  # noqa: E402


def vkey(v: str) -> tuple[int, ...]:
    return tuple(int(x) for x in re.findall(r"\d+", v))


def find_previous(prev_dir: str, new_version: str) -> list[tuple[str, str]]:
    found: dict[str, str] = {}
    pat = re.compile(r"^sse-connect-v?(\d+(?:\.\d+)*)\.apk$", re.I)
    for root, _, files in os.walk(prev_dir):
        for name in files:
            m = pat.match(name)
            if m and vkey(m.group(1)) < vkey(new_version):
                found[m.group(1)] = os.path.join(root, name)
    return [(v, found[v]) for v in sorted(found, key=vkey, reverse=True)]


def previous_code(path: str) -> int | None:
    folder = os.path.dirname(path)
    for name in os.listdir(folder):
        if name.lower().endswith(".json") and "update" in name.lower():
            try:
                with open(os.path.join(folder, name), "r", encoding="utf-8") as f:
                    val = json.load(f).get("versionCode")
                return int(val) if val is not None else None
            except Exception:
                pass
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--app", default="sse-connect")
    ap.add_argument("--edition", default="default")
    ap.add_argument("--apk", required=True)
    ap.add_argument("--version", required=True)
    ap.add_argument("--code", type=int, required=True)
    ap.add_argument("--prev", required=True, help="folder holding older sse-connect-v*.apk files")
    ap.add_argument("--out", required=True)
    ap.add_argument("--notes-file")
    ap.add_argument("--max-patches", type=int, default=3)
    ap.add_argument("--max-ratio", type=float, default=0.9, help="keep patch only if smaller than this share of full APK")
    ap.add_argument("--bsdiff", default=os.environ.get("BSDIFF", "bsdiff"), help="command: <cmd> old new patch")
    a = ap.parse_args()

    os.makedirs(a.out, exist_ok=True)
    with open(a.apk, "rb") as f:
        new_bytes = f.read()
    apk_name = os.path.basename(a.apk)
    apk_sha = bsdiff40.sha256(new_bytes)
    notes = ""
    if a.notes_file and os.path.exists(a.notes_file):
        with open(a.notes_file, "r", encoding="utf-8") as f:
            notes = f.read().strip()[:4000]

    patches = []
    for old_version, old_path in find_previous(a.prev, a.version)[: a.max_patches]:
        patch_name = f"sse-connect-v{a.version}-from-{old_version}.patch"
        patch_path = os.path.join(a.out, patch_name)
        try:
            subprocess.run(a.bsdiff.split() + [old_path, a.apk, patch_path], check=True, capture_output=True)
            with open(old_path, "rb") as f:
                old_bytes = f.read()
            with open(patch_path, "rb") as f:
                patch_bytes = f.read()
            rebuilt = bsdiff40.apply(old_bytes, patch_bytes, expected_size=len(new_bytes))
            if bsdiff40.sha256(rebuilt) != apk_sha:
                raise bsdiff40.PatchError("rebuilt APK checksum does not match new APK")
            if len(patch_bytes) >= a.max_ratio * len(new_bytes):
                print(f"skip   {patch_name}: {len(patch_bytes):,} bytes is not much smaller than full {len(new_bytes):,}")
                os.remove(patch_path)
                continue
            patches.append({
                "fromVersion": old_version,
                "fromVersionCode": previous_code(old_path),
                "fromSha256": bsdiff40.sha256(old_bytes),
                "name": patch_name,
                "size": len(patch_bytes),
                "sha256": bsdiff40.sha256(patch_bytes),
                "algo": "bsdiff-bz2",
            })
            pct = 100.0 * len(patch_bytes) / max(1, len(new_bytes))
            print(f"patch  {patch_name}: {len(patch_bytes):,} bytes ({pct:.1f}% of full APK), verified")
        except Exception as e:
            print(f"drop   {patch_name}: {e}")
            if os.path.exists(patch_path):
                os.remove(patch_path)

    manifest = {
        "schema": 1,
        "app": a.app,
        "edition": a.edition,
        "version": a.version,
        "versionCode": a.code,
        "apk": {"name": apk_name, "size": len(new_bytes), "sha256": apk_sha},
        "patches": patches,
        "notes": notes,
    }
    out = os.path.join(a.out, "sse-connect-update.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"wrote  {os.path.basename(out)} with {len(patches)} patch(es)")


if __name__ == "__main__":
    main()
