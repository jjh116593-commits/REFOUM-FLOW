"""Create isolated v1.9.158 candidates from the exact published v1.9.157 ZIPs.

This program never installs the candidates or emits release approval. Without
--local-runtime, run it from a full REFOUM-FLOW checkout (or use --source-repo).
"""
from pathlib import Path, PurePosixPath
import argparse
import hashlib
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
OLD, NEW = "1.9.157", "1.9.158"
BASE_COMMIT = "ee15a12602182643555338d4923c9cb9f2025073"
PUBLISHED_COMMIT = "c3274b2b4ed51da43ba168b3adf30c88fc671986"
ARCHIVES = {
    "FLOW": ("Update", "4b9617afed0939fce441f5eaf5c1c207bc45b52ee34c052ce1a4415ef0c3861e"),
    "SIGNAL": ("Install_Update", "00d1f3eedcad0f7ac3b5910ae45be7e1c83e9a6ed9c1accb0b5378176cabb2a8"),
}
TEXT_EXT = {".js", ".cjs", ".html", ".json", ".ps1", ".cmd", ".cs", ".md", ".txt", ".css"}
META = ("SOURCE_INFO.json", "SOURCE_COMMIT.json")
SOURCE_PATHS = ("src", "scripts", "public", "server", "build-assets")
RECEIPTS = ("cumulative-verified-fix66-r5.json", "fix67-staff-r10.json")
OUTPUT_HTML = ("index.html", "training-board.html", "training.html")


def digest(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def json_write(path, obj):
    path.write_bytes((json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode())


def replace_one(path, previous, new):
    previous, new = previous.encode(), new.encode()
    data = path.read_bytes()
    if data.count(previous) != 1:
        raise ValueError(f"Expected one stable edit anchor in {path.name}: {previous!r}")
    path.write_bytes(data.replace(previous, new))


def tree_inventory(folder):
    return {p.relative_to(folder).as_posix(): digest(p) for p in sorted(folder.rglob("*")) if p.is_file()}


def inventory(folder):
    # Shared by the cumulative installers. Run before writing the package's list.
    release = re.fullmatch(r"FLOW_(\d+)\.(\d+)\.(\d+)", folder.name)
    if release and tuple(map(int, release.groups())) >= (1, 9, 182):
        if folder.name != f"FLOW_{NEW}":
            raise ValueError("Unexpected server version in packaging workspace")
        subprocess.run(["node", str(HERE.parent / "scripts/verify-flow-inventories.cjs"),
                        str(folder.resolve()), "1.9.180" if NEW=="1.9.182" else OLD], check=True)
    rows = tree_inventory(folder)
    rows.pop("SHA256SUMS.txt", None)
    listing = "".join(f"{h}  {p}\n" for p, h in sorted(rows.items()))
    (folder / "SHA256SUMS.txt").write_bytes(listing.encode())


def pinned_inputs(release_dir):
    files = {}
    for role, (suffix, expected) in ARCHIVES.items():
        path = release_dir / f"REFOUM_{role}_v{OLD}_{suffix}.zip"
        if digest(path) != expected:
            raise ValueError(f"published {OLD} {role} SHA-256 mismatch: {path.name}")
        # v182 R1 produced duplicate inventory keys after a chain of upgrades.
        if role == "FLOW" and OLD == "1.9.182" and expected == "f733f35849b04fb9ba0361c5e4cffe36fe6e8655d8f0d8cb6cccccfa31325995":
            raise ValueError("v1.9.182 R1 cannot seed a successor. Use the verified R2 server installer.")
        files[role] = path
    return files


def extract_fixture(archive_path, role, dest):
    prefix = f"{role}_{OLD}"
    with zipfile.ZipFile(archive_path) as archive:
        names = set()
        for info in archive.infolist():
            name = info.filename.rstrip("/")
            parts = PurePosixPath(name).parts
            normalized = name.casefold()
            if (
                not parts or parts[0] != prefix or any(p in (".", "..") for p in name.split("/"))
                or "\\" in name or ":" in name or normalized in names
                or stat.S_ISLNK(info.external_attr >> 16)
            ):
                raise ValueError(f"Unexpected entry in pinned {role} archive: {info.filename}")
            names.add(normalized)
        archive.extractall(dest)
    meta = json.loads((dest / prefix / META[0]).read_bytes())
    if meta.get("sourceCommit") != PUBLISHED_COMMIT or meta.get("productVersion") != OLD:
        raise ValueError(f"Unexpected published {role} source provenance")


def overlay(target, patch):
    # Treat the already isolated target as the patch root even inside another
    # checkout. Git's default path checks still reject escapes from that root.
    env = dict(os.environ, GIT_CEILING_DIRECTORIES=str(target.parent.resolve()))
    args = ["git", "-c", "core.autocrlf=false", "apply", "--whitespace=nowarn"]
    subprocess.run([*args, "--check", str(patch)], cwd=target, env=env, check=True)
    subprocess.run([*args, str(patch)], cwd=target, env=env, check=True)


def advance_version(folder):
    for p in folder.rglob("*"):
        if not p.is_file() or p.suffix.lower() not in TEXT_EXT:
            continue
        if p.name in {"manifest.json", "SHA256SUMS.txt", "RELEASE_APPROVAL.json", *META}:
            continue
        before = p.read_bytes()
        updated = (before.replace(OLD.encode(), NEW.encode())
                   .replace(b"workflow-157", b"workflow-158")
                   .replace(b"RELEASE_157_FILES", b"RELEASE_158_FILES"))
        if updated != before:
            p.write_bytes(updated)


def synthesize_html(files, source_repo, local_runtime):
    with tempfile.TemporaryDirectory(prefix="refoum158-build-") as tmp:
        build = Path(tmp) / "runtime"
        build.mkdir()
        if local_runtime is not None:
            # Supply development-only assets; bytes in the exact published
            # payload tree always win, except for explicitly applied deltas.
            for name in SOURCE_PATHS:
                shutil.copytree(local_runtime / name, build / name)
        else:
            blob = subprocess.check_output(
                ["git", "archive", BASE_COMMIT, *SOURCE_PATHS], cwd=source_repo
            )
            with tarfile.open(fileobj=io.BytesIO(blob)) as archive:
                archive.extractall(build, filter="data")
        shutil.copytree(files, build, dirs_exist_ok=True)
        # This source is compiled into the HTML, not installed as an independent
        # payload. Require its exact prior bytes and allow no package file additions.
        guard = build / "src/operations-ui-v18.js"
        if local_runtime is not None:
            guard.write_bytes(subprocess.check_output(
                ["git", "show", BASE_COMMIT + ":src/operations-ui-v18.js"], cwd=source_repo))
        if digest(guard) != "fa67ad0633544b6de9e7d8cf4eb3d5d0aab1fa70fec5b0685fae3b750c70d6cf":
            raise ValueError("Pinned v157 form guard has unexpected source bytes")
        overlay(build, HERE / "build.patch")
        subprocess.run([sys.executable, "scripts/materialize-build-assets.py"], cwd=build, check=True)
        subprocess.run(["node", "scripts/build.cjs"], cwd=build, check=True)
        for name in OUTPUT_HTML:
            shutil.copyfile(build / "public" / name, files / "public" / name)


def update_controller_pins(controllers, payload_hashes):
    inventory = json.dumps(payload_hashes, separators=(",", ":")).encode()
    for p in controllers:
        result, count = re.subn(rb"const RELEASE_158_FILES=\{[^\n]+?\};",
                               lambda _: b"const RELEASE_158_FILES=" + inventory + b";",
                               p.read_bytes())
        if count != 1:
            raise ValueError(f"Could not rewrite the exact payload pins in {p}")
        p.write_bytes(result)


def manifest_update(manifest, prior, current, old_control, new_control):
    for k in ("version", "installerRevision", "design_revision", "installerBuild", "nativeVersion"):
        manifest[k] = manifest[k].replace(OLD, NEW)
    manifest["baselines"].insert(0, {"id": OLD + "-approved", "hashes": prior})
    for item in manifest["files"]:
        if item["after"] not in item["before"]:
            item["before"].append(item["after"])
        item["after"] = current[item["path"]]
    for item in [*manifest["controllers"].values(), *manifest["controllerVariants"]]:
        item.update(after=new_control, afterRelease=NEW)
    if old_control in manifest["controllers"]:
        raise ValueError("Duplicate published v157 server controller baseline")
    for receipt in RECEIPTS:
        item = dict(file="controllers/current.cjs", after=new_control, receipt=receipt,
                    release=OLD, afterRelease=NEW)
        manifest["controllers"][old_control] = item
        manifest["controllerVariants"].append(dict(before=old_control, **item))


def candidate_identity(patches):
    ci_sha = os.environ.get("GITHUB_SHA")
    if ci_sha:
        if re.fullmatch(r"[a-f0-9]{40}", ci_sha) is None:
            raise ValueError("GITHUB_SHA must be the checked-out 40-digit Git SHA")
        return ci_sha, "git-commit"
    # Stable local candidate identifier, not a claimed Git commit or approval.
    fingerprint = hashlib.sha256()
    for _, sha in ARCHIVES.values():
        fingerprint.update(bytes.fromhex(sha))
    fingerprint.update(bytes.fromhex(digest(Path(__file__))))
    for patch in patches:
        fingerprint.update(bytes.fromhex(digest(patch)))
    return fingerprint.hexdigest()[:40], "local-candidate-fingerprint"


def write_candidate_notes(flow, staff, commit, kind, patches, manifest):
    notice = "Windows 검증 전 후보입니다. 병원 업무 PC나 운영 서버에 설치하지 마세요."
    descriptions = (
        "연속 환자 호출 표시와 알림음, 호출 접수 진행 상태, 직원 화면의 즐겨찾기·구분선 가독성을 수정했습니다."
    )
    for folder in (staff, flow / "NativeHost", flow):
        (folder / "VERIFICATION_REPORT_KO.md").unlink(missing_ok=True)
        (folder / "RELEASE_APPROVAL.json").unlink()
        # Preserve every inherited guard and require proof of both new paths.
        release_checks = "'reboot-lock','dock-bidirectional','dock-audio-dispatch'"
        replace_one(folder / "release-gate.cjs", "'reboot-lock'];", release_checks + "];")
        replace_one(folder / "RELEASE_GATE.ps1", "'reboot-lock'))", release_checks + "))")
        readme = folder / ("README_KO.md" if folder == flow else "README_KO.txt")
        prior_readme = readme.read_text(encoding="utf-8-sig")
        readme.write_bytes((f"RE:FOUM {NEW} 테스트 전용 후보\n\n{notice}\n{descriptions}\n\n"
                            + prior_readme).encode("utf-8-sig"))
        for name in META:
            path = folder / name
            meta = json.loads(path.read_bytes())
            meta.update(
                baseSourceCommit=PUBLISHED_COMMIT, sourceCommit=commit, sourceCommitKind=kind,
                productVersion=NEW, nativeFileVersion=NEW + ".0",
                installerBuild=manifest["installerBuild"],
                compatibilityTargets=[b["id"] for b in manifest["baselines"]],
                candidate="test-only; Windows verification required",
                baselineArchivesSha256={role: details[1] for role, details in ARCHIVES.items()},
                candidatePatchesSha256={patch.name: digest(patch) for patch in patches},
                candidatePreparerSha256=digest(Path(__file__)),
            )
            json_write(path, meta)
        inventory(folder)


def prepare(release_dir, dest, source_repo, local_runtime):
    inputs = pinned_inputs(release_dir)
    patches = (HERE / "web.patch", HERE / "native.patch", HERE / "build.patch")
    commit, kind = candidate_identity(patches)
    if dest.exists() and (not dest.is_dir() or any(dest.iterdir())):
        raise ValueError(f"Extraction destination must be fresh or empty: {dest}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".refoum158-", dir=dest.parent) as tmp:
        stage = Path(tmp) / "extract"
        stage.mkdir()
        for role, path in inputs.items():
            extract_fixture(path, role, stage)
            shutil.copytree(stage / f"{role}_{OLD}", stage / f"{role}_{NEW}")
        flow, staff, old = (stage / name for name in (f"FLOW_{NEW}", f"SIGNAL_{NEW}", f"FLOW_{OLD}"))
        native = flow / "NativeHost"
        files = flow / "files"
        manifest = json.loads((flow / "manifest.json").read_bytes())
        prior = {i["path"]: i["after"] for i in manifest["files"]}
        file_names = set(tree_inventory(files))
        if any(digest(files / name) != expected for name, expected in prior.items()):
            raise ValueError("Pinned published FLOW files do not match their source manifest")
        overlay(files, patches[0])
        overlay(native / "WindowsApp/src", patches[1])
        overlay(staff / "WindowsApp/src", patches[1])
        if set(tree_inventory(files)) != file_names:
            raise ValueError("v158 web patch must not add or remove files in the verified v157 payload")
        for folder in (flow, staff):
            advance_version(folder)
        synthesize_html(files, source_repo, local_runtime)
        current = {name: digest(files / name) for name in prior}
        old_control = digest(old / "controllers/current.cjs")
        controllers = [flow / "controllers/current.cjs",
                       native / "WindowsApp/server-start.cjs", staff / "WindowsApp/server-start.cjs"]
        # Keep the exact prior product in all explicit runtime allowlists.
        # The bulk version advance above moved the prior list tail to the new
        # version; this gap otherwise blocks the *verified* v157 before hashes
        # and rollback integrity checks can run.
        for entry in (flow / "inspect.cjs", *controllers):
            replace_one(entry, "'1.9.156','1.9.158'].includes(pkg.version)",
                        "'1.9.156','1.9.157','1.9.158'].includes(pkg.version)")
            # Do not forward PowerShell 5 EncodedCommand CLIXML progress through
            # Node's stderr into the parent native-command stream.
            query_start = "$ErrorActionPreference='Stop';"+chr(34)+"+query"
            replace_one(entry, query_start, query_start.replace(";"+chr(34), ";$ProgressPreference='SilentlyContinue';"+chr(34)))
            replace_one(entry, "encoding:'utf8',windowsHide:true,timeout:8000}",
                        "encoding:'utf8',windowsHide:true,timeout:8000,stdio:['ignore','pipe','pipe']}")
        launcher = flow / "launcher-state.cjs"
        replace_one(launcher, "$ErrorActionPreference='Stop';$p=$env:REFOUM_CHECK_EXE;",
                    "$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';$p=$env:REFOUM_CHECK_EXE;")
        replace_one(launcher, "encoding:'utf8',windowsHide:true,timeout:15000}",
                    "encoding:'utf8',windowsHide:true,timeout:15000,stdio:['ignore','pipe','pipe']}")
        update_controller_pins(controllers, current)
        manifest_update(manifest, prior, current, old_control, digest(controllers[0]))
        json_write(flow / "manifest.json", manifest)

        startup = "WindowsApp/StaffRuntime/START_ALL.ps1"
        old_startup = digest(old / "NativeHost" / startup)
        if old_startup != digest(stage / f"SIGNAL_{OLD}" / startup):
            raise ValueError("Published server and employee baseline startup hash differs")
        for folder in (staff, native):
            native_sha = digest(folder / "WindowsApp/server-start.cjs")
            (folder / "WindowsApp/V1_9_158_CONTROLLER_SHA256.txt").write_bytes((native_sha + "\n").encode())
            ps = folder / "STAFF_FIX67_QUICK_WORK.ps1"
            replace_one(ps, "'1.9.158' {'V1_9_157_CONTROLLER_SHA256.txt'}",
                        "'1.9.157' {'V1_9_157_CONTROLLER_SHA256.txt'}\n  '1.9.158' {'V1_9_158_CONTROLLER_SHA256.txt'}")
            switch = "$allowed=if($Release -eq '1.9.156')"
            replace_one(ps, switch,
                        "$allowed=if($Release -eq '1.9.157'){@('" + old_startup + "')} elseif($Release -eq '1.9.156')")
            if ps.read_bytes().count(b"'1.9.156','1.9.158'") != 2:
                raise ValueError("Unexpected inherited staff rollback/version list")
            data = ps.read_bytes().replace(b"'1.9.156','1.9.158'", b"'1.9.156','1.9.157','1.9.158'")
            ps.write_bytes(data)
        replace_one(flow / "VERIFY_PACKAGE.cjs", "V1_9_157_CONTROLLER_SHA256", "V1_9_158_CONTROLLER_SHA256")
        anchor = " if(kind==='verified'&&baseline==='1.9.156-approved')"
        replace_one(flow / "launcher-state.cjs", anchor,
                    " if(kind==='verified'&&baseline==='1.9.157-approved')return actual==='"
                    + old_startup + "';\n" + anchor)
        anchor = "'1.9.144-approved','1.9.156-approved'"
        replace_one(flow / "INTEGRATED_R10.ps1", anchor,
                    "'1.9.144-approved','1.9.157-approved','1.9.156-approved'")

        changed = [n for n, h in current.items() if h != prior[n]]
        (flow / "CHANGED_FILES.txt").write_bytes(
            ("Changed FLOW/files paths against the exact published v1.9.157 payload.\n"
             + "\n".join(sorted(changed)) + "\n").encode()
        )
        write_candidate_notes(flow, staff, commit, kind, patches, manifest)
        if tree_inventory(native) != tree_inventory(staff):
            raise ValueError("Packaged NativeHost and standalone SIGNAL differ")
        subprocess.run(["node", str(flow / "VERIFY_PACKAGE.cjs")], cwd=flow, check=True)
        if dest.exists():
            dest.rmdir()
        stage.rename(dest)
    print(json.dumps({"candidate": NEW, "sourceCommit": commit, "provenance": kind,
                      "output": str(dest), "productionApproval": False}, ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("published_v157_zip_directory", type=Path)
    parser.add_argument("extract_destination", type=Path)
    parser.add_argument("--source-repo", type=Path, default=HERE.parent,
                        help="full Git checkout with the pinned historical source object")
    parser.add_argument("--local-runtime", type=Path,
                        help="development runtime providing local build assets; still overlays exact v157 payload")
    args = parser.parse_args()
    try:
        prepare(args.published_v157_zip_directory.resolve(), args.extract_destination.resolve(),
                args.source_repo.resolve(), args.local_runtime.resolve() if args.local_runtime else None)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"prepare v{NEW}: {error}\n")


if __name__ == "__main__":
    main()
