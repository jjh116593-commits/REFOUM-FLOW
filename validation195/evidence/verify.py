"""Audit local synthetic trial outputs. Python 3.12. One fresh directory per final candidate."""
import csv
from datetime import datetime
import hashlib
import json
from pathlib import Path
import statistics
import sys

if not __debug__:
    raise RuntimeError("Assertions required")

here = Path(__file__).resolve().parent
acceptance = here.parent / "acceptance"
version = "1.9.195"


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def read(p):
    return json.loads(p.read_bytes())


def rows(p):
    return [json.loads(line) for line in p.read_text("utf-8").splitlines()]


def soak(root):
    status, = (root / "proof").glob("soak-*/status.json")
    end = read(status)
    assert end["status"] == "passed", "No uninterrupted 8 h pass"
    heartbeats = status.with_name("heartbeats.jsonl")
    trail = rows(heartbeats)
    assert len(trail) == 484 and trail[-1] == end
    assert [x["status"] for x in trail] == ["starting"] + ["running"]*481 + ["verifying","passed"]
    start = datetime.fromisoformat(end["startedAt"])
    # startedAt and earliestEndAt are sampled by separate clock reads.
    # Require the full monotonic duration AND the later wall-clock deadline.
    deadline = datetime.fromisoformat(end["earliestEndAt"])
    assert 28800 <= (deadline-start).total_seconds() <= 28801
    assert end["verifiedShutdownBackup"] and end["verifiedRequestSet"] and end["verifiedHourlyBackups"] >= 8
    assert end["intervalSeconds"] == 60 and end["targetSeconds"] == 28800 and end["plannedCycles"] == 480
    assert end["inventorySHA256"] == sha(acceptance / "runtime.sha256")
    assert end["runnerSHA256"] == sha(acceptance / "soak.cjs")
    assert end["deltaSHA256"] == sha(acceptance / "delta.json")
    assert end["runtimeSHA256"] == read(acceptance / "delta.json")["server/server.cjs"]["after"]
    assert 0 <= end["maxScheduleLagMs"] < 30000
    assert end["run"] == status.parent.name
    for x in trail:
        assert x["run"] == end["run"] and x["mode"] == "soak" and x["version"] == version
        assert x["errors"] == 0 and x["staffSessions"] == 4 and x["initialPriorVisits"] == 50000
    for i,x in enumerate(trail[1:]):
        assert all(x[k] == end[k] for k in ("startedAt","uiBase","runnerSHA256","runtimeSHA256","inventorySHA256","deltaSHA256"))
        elapsed = x["progressSeconds"]
        stamp = (datetime.fromisoformat(x["at"]) - start).total_seconds()
        assert abs(elapsed-stamp) < 5
        if i:
            assert elapsed >= trail[i]["progressSeconds"]
            assert stamp >= (datetime.fromisoformat(trail[i]["at"])-start).total_seconds()
        c = min(i,480)
        assert all(x[k] == c for k in ("completedCycles","callsDelivered","deviceReceipts","deskReplies","returns"))
        count = (8*c+4 if i else 0) + (4 if i>480 else 0)
        assert x["clinicalConfirmations"] == x["clinicalWrites"] == count
        assert x["replaysVerified"] == count//4 and x.get("reconnects",0) == c//60
        if i:
            assert x["expectedRevision"] == trail[1]["expectedRevision"] + count + 3*c
            assert x["live"]["streams"] == x["live"]["sessions"] == 1
            assert x["live"]["reconnects"] == c//60
            if i>1:
                assert x["live"]["uptimeSeconds"] >= trail[i]["live"]["uptimeSeconds"]
        if 0 < i <= 480:
            assert 60*(i-1) <= elapsed < 60*i+30
        if i > 480:
            assert elapsed >= 28800 and stamp >= 28800 and datetime.fromisoformat(x["at"]) >= deadline
    trend = []
    for h in range(8):
        hour = [x["live"] for x in trail[2+h*60:2+(h+1)*60]]
        assert len(hour) == 60
        trend.append({metric: [min(col),statistics.median(col),max(col)]
                      for metric in ["rssMiB","heapMiB"] for col in [[x[metric] for x in hour]]})
    return dict(status=end,heartbeatSHA256=sha(heartbeats),hourlyMinMedianMax=trend)


def compare(root):
    samples = root / "comparison/samples.jsonl"
    data = rows(samples)
    harness = here.parents[1] / "validation194/bench194.cjs"
    index = {}
    for x in data:
        assert x["delta"] == sha(acceptance/"delta.json") and x["harness"] == sha(harness)
        assert x["hourlyBackups"] >= 1 and x["shutdownMatched"]
        a,i,v,c,k = [x[t] for t in ["scenario","pair","visits","clients","version"]]
        assert x["key"] == f"{a}-{i}-{v}-{c}-{k}" and x["key"] not in index
        n = 5 if a == "work" else 1
        assert x["uniqueClinicalCommits"] == x["verifiedReplays"] == x["workMs"]["n"] == n*c
        assert x["verifiedReplies"] == 1+n and x["sseMs"]["n"] == n
        if a == "expiry":
            assert x["timers"]["expiredOnce"] == c
        index[x["key"]] = x
    assert len(index) == 152
    file = root/"comparison/comparison.csv"
    with file.open(encoding="utf-8",newline="") as f:
        header,*result = csv.reader(f)
    assert len(header) == 12 and len(result) == 13
    cases = [("expiry",50000,8)]+[("work",v,c) for v in [5000,10000,30000,50000] for c in [4,8,12]]
    for (a,v,c), row in zip(cases,result,strict=True):
        n = 6 if a=="work" else 4
        assert row[:4] == [a,str(v),str(c),str(n)]
        groups = [[index[f"{a}-{i}-{v}-{c}-{k}"] for i in range(n)] for k in ("1.9.194",version)]
        values = []
        for metric,p in [("workMs","p95"),("sseMs","p50")]:
            b,t = (statistics.median(x[metric][p] for x in g) for g in groups)
            values += [round(m,2) for m in (b,t,(t/b-1)*100)]
        assert list(map(float,row[4:])) == values+[max(x["sseMs"]["max"] for x in g) for g in groups]
    return dict(samplesSHA256=sha(samples),csvSHA256=sha(file),samples=len(index),
                byVersion={k:{field:sum(x[field] for x in data if x["version"]==k)
                for field in ("uniqueClinicalCommits","verifiedReplies","verifiedReplays")}
                for k in ("1.9.194",version)})


def replay(root,previous):
    f, = (root/"replay").glob(("previous" if previous else "today")+"-run-*.json")
    r = read(f)
    assert r["version"] == version and r["stage"] == "passed" and r["previousDay"] is previous
    assert r["staffSessions"] == 12 and r["synthetic"] and r["activeBeds"] == 12
    assert r["runnerSHA256"] == sha(here/"replay.cjs") and r["inventorySHA256"] == sha(acceptance/"runtime.sha256")
    assert all(r[k] == 5060 for k in ("uniqueTarget","successful","confirmedBeforeRestart","confirmedAfterRestart","replayAcknowledged"))
    before = r["beforeRestart"]
    assert before == r["afterReplays"] and before["uniqueStoredIDs"] == before["auditRows"] == 5060
    assert before["backupMatches"] and before["archiveReceipts"] > 0
    assert not any(before[k] for k in ["missing","duplicate","unexpected","mismatch"])
    assert set(r["httpStatus"]) == {"200"}
    return dict(sha256=sha(f),previousDay=previous,successful=r["successful"],replayed=r["replayAcknowledged"],disk=before)


if __name__ == "__main__":
    root = Path(sys.argv[1])
    results = dict(soak=soak(root),comparison=compare(root),replay=[replay(root,p) for p in (False,True)])
    print(json.dumps(results,indent=2))
