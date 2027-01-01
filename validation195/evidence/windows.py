"""Recheck distributable ZIPs against synthetic Windows proof files from one run.
Usage: python windows.py <run-dir> <commit SHA> <run ID>
run-dir contains <artifact-name>.zip files as downloaded from GitHub Actions.
"""
import os
import sys
import hashlib
from pathlib import Path
import json
import subprocess
import tempfile
import zipfile

if not __debug__:
    raise RuntimeError("Assertions required")


def sha(b):
    return hashlib.sha256(b).hexdigest()


def audit(root, commit, run):
    def bundle(name):
        with zipfile.ZipFile(root / (name + ".zip")) as z:
            assert z.testzip() is None
            items = {k:z.read(k) for k in z.namelist() if not k.endswith("/")}
            assert len(items) == len([x for x in z.infolist() if not x.is_dir()])
            return items

    def read(b):
        return json.loads(b.decode("utf-8-sig"))

    names = ["REFOUM_FLOW_v1.9.195_Update.zip", "REFOUM_SIGNAL_v1.9.195_Install_Update.zip"]
    archives = bundle("REFOUM-1.9.195-candidate-archives")
    assert set(archives) == set(names+["SHA256SUMS.txt"])
    functional = bundle("functional195")
    gui = bundle("evidence195-gui")
    reports = {**functional,**gui}
    for group in ["workspace","current"]+[f"from{i}" for i in range(184,193)]:
        candidate = bundle("evidence195-"+group)
        proof = read(candidate["matrix-"+group+".json"])
        assert proof["commit"] == commit and proof["final"] is False
        assert proof["log"] == sha(candidate["matrix-"+group+".txt"])
        reports.update(candidate)
    functionalEvidence = read(reports["functional-evidence.json"])
    assert functionalEvidence["exitCode"] == 0 and functionalEvidence["commit"] == commit
    assert functionalEvidence["logSha256"] == sha(functional["server-web-regression.txt"])
    assert read(gui["candidate-cycles.json"])["sha256"] == sha(gui["candidate-cycles.txt"])
    inventory = {}
    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder)
        for name,data in archives.items():
            (out/name).write_bytes(data)
        check = Path(__file__).resolve().parent.parent / "check_archives.py"
        subprocess.run([sys.executable, str(check), str(out)], check=True, stdout=sys.stderr,
                       env=dict(os.environ,GITHUB_SHA=commit,GITHUB_RUN_ID=str(run)))
        for pkg,name in zip(["FLOW_1.9.195","SIGNAL_1.9.195"], names, strict=True):
            with zipfile.ZipFile(out/name) as z:
                approval = read(z.read(pkg+"/RELEASE_APPROVAL.json"))
                if pkg.startswith("FLOW"):
                    assert functionalEvidence["candidateSha256"] == sha(z.read(pkg+"/files/public/index.html"))
                assert len(approval["evidenceSha256"]) >= 40
                for file,digest in approval["evidenceSha256"].items():
                    assert sha(reports[file]) == digest, file
                sums = z.read(pkg+"/SHA256SUMS.txt").decode("utf-8").splitlines()
                lines = sorted(line for line in sums if line[66:].split("/")[-1] not in
                               ("SHA256SUMS.txt","RELEASE_APPROVAL.json"))
                digest = sha(("\n".join(lines)+"\n").encode())
                assert digest == approval["inventorySha256"]
                inventory[pkg] = digest
                assert approval["windowsProductionBaselines"] == list(range(193,183,-1))
                assert set(approval["checks"].values()) == {"pass"}

    assert all(read(reports[f])[key] == digest for key,digest in inventory.items()
               for f in reports if f.startswith("matrix-") and f.endswith(".json"))
    verified = {}
    for group in ["workspace","current"]+[f"from{i}" for i in range(184,193)]:
        n = int(group[4:]) if group.startswith("from") else 193
        data = bundle("tested195-"+group)
        proof = read(data[f"matrix-{group}.json"])
        log = data[f"matrix-{group}.txt"]
        assert proof["commit"] == commit and proof["versions"] == [n] and proof["final"] is True
        assert proof["log"] == sha(log)
        assert all(proof[pkg] == digest for pkg,digest in inventory.items())
        message = log.decode("utf-8-sig")
        assert "ℹ fail 0" in message and "ℹ cancelled 0" in message
        record = {"logSHA256":proof["log"],"base":n}
        if group != "workspace":
            assert f"PASS checksum inventory update, reapply, rollback {n} 2" in message
            result = read(data[f"baseline-{n}-result.json"])
            assert result["baseline"] == n and all(result[k] for k in ("mixedVersions","rollback","checked","final"))
            staff = read(data[f"staff-v{n}-update-result.json"])
            assert staff["passed"] and staff["baseline"] == f"1.9.{n}.0" and staff["nativeVersion"] == "1.9.195.0"
            assert all(s in staff["checks"] for s in ["rollback leaves user settings and credential unchanged",
                "actual Rollback restores previous executable",
                "upgrade succeeds again after rollback without overwriting backup",
                "same-version corrected update is idempotent"])
            record.update(staffChecks=len(staff["checks"]),rollback=result["rollback"],mixed=result["mixedVersions"])
        else:
            assert "actual Windows integrated workspace" in message and "ℹ pass 0" not in message
        verified[group] = record
    return {"windowsCommit":commit,"runId":run,"inventory":inventory,
            "prePackProofsVerified":len(approval["evidenceSha256"]),
            "nativeAudio":read(gui["dock-native-audio.json"]),
            "archives":{n:sha(archives[n]) for n in names},"sealedResults":verified}


if __name__ == "__main__":
    print(json.dumps(audit(Path(sys.argv[1]),sys.argv[2],int(sys.argv[3])),indent=2))
