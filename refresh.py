"""Aggregate public complaint records for the local BankSense app."""

import csv, datetime as dt, urllib.request, urllib.parse, io, collections, sys, json
from pathlib import Path

root = Path(__file__).resolve().parent
url = "https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/"


def fetch(start, end):
    params = dict(
        product="Credit card",
        format="csv",
        no_aggs="true",
        date_received_min=str(start),
        date_received_max=str(end),
    )
    query = url + "?" + urllib.parse.urlencode(params)
    c = collections.Counter()
    seen = set()
    with urllib.request.urlopen(query, timeout=180) as f:
        for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig", newline="")):
            d = r["Date received"][:10]
            if not start <= dt.date.fromisoformat(d) <= end:
                raise ValueError(d)
            cid = r["Complaint ID"]
            if not cid or cid in seen:
                raise ValueError("Missing or duplicate complaint ID")
            seen.add(cid)
            if r["Product"] != "Credit card" or not r["Company"] or not r["Issue"]:
                raise ValueError("Invalid row")
            c[d, r["Product"], r["Company"], r["Issue"]] += 1
    if len(set(k[0] for k in c)) != (end - start).days + 1:
        raise ValueError("Incomplete range")
    return dict(
        source=query,
        downloaded=str(dt.date.today()),
        total=len(seen),
        rows=[[*k, v] for k, v in sorted(c.items())],
    )


def build(result):
    if sum(r[-1] for r in result["rows"]) != result["total"]:
        raise ValueError("Count mismatch")
    payload = json.dumps(result, ensure_ascii=True).replace("<", r"\u003c")
    page = (
        (root / "template.html")
        .read_text(encoding="utf8")
        .replace("/*ENGINE*/", (root / "engine.js").read_text(encoding="utf8"))
        .replace("/*ANALYST*/", (root / "analyst.js").read_text(encoding="utf8"))
        .replace("SNAPSHOT_PLACEHOLDER", payload)
    )
    out = root / "BankSense.html"
    tmp = out.with_suffix(".tmp")
    tmp.write_text(page, encoding="utf8")
    tmp.replace(out)
    print("Built", out, result["total"], "complaints")


if __name__ == "__main__":
    if "--json" in sys.argv:
        end=dt.date.today()-dt.timedelta(days=30)
        print(json.dumps(fetch(end-dt.timedelta(days=83),end)))
    elif "--offline" in sys.argv:
        build(json.loads((root / "snapshot.json").read_text()))
    else:
        end = (
            dt.date.fromisoformat(sys.argv[1])
            if len(sys.argv) > 1
            else dt.date.today() - dt.timedelta(days=30)
        )
        result = fetch(end - dt.timedelta(days=83), end)
        tmp = root / "snapshot.tmp"
        tmp.write_text(json.dumps(result))
        build(result)
        tmp.replace(root / "snapshot.json")
