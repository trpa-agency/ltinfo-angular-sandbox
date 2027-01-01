"""Appends the daily mean mid-lake surface temperature to the file the Lake Conditions page charts.

The readings are the four mid-lake research buoys (tb1 to tb4) that the UC Davis Tahoe
Environmental Research Center (TERC) serves from the data service behind its lake conditions
page: water temperature half a meter below the surface, every 20 minutes, in degrees Celsius,
with times in UTC. The service has no documentation and no published terms, it holds only the
recent record (the buoys start on Mar. 1, 2025, and the readings it served before then are
gone), and it is small: on Dec. 31, 2026 sixteen requests at once made it time out for about ten
minutes. So this asks for one buoy at a time with a pause between requests, and the file, not
the service, is the record. A day already in the file stays when the service no longer returns it.

The method follows the Climate Resilience Dashboard chart the file started from
(get_all_temp_midlake in that repo's climate_conditions.py), so the series reads as one:

  1. At each reading time, the mean of the buoys that reported.
  2. The mean of those over each UTC day, converted to degrees Fahrenheit ("Daily mean").
     "Buoys" is how many buoys reported that day. A day with fewer than MIN_READINGS reading
     times is left out, and so is today, which is not over.
  3. "Temperature", the value charted, is the mean of the daily means in the seven days ending
     on that date, when at least MIN_DAYS of them have one.

The file holds three kinds of rows:

  - Mar. 1, 2025 on: read from the service, with a Daily mean and Buoys.
  - Mar. 30, 2023 to Mar. 28, 2024: recovered by --recover from the version of the chart
    committed on Mar. 29, 2024 (RECOVER below), the one version that drew every reading, not an
    average. Those readings are step 1 above, already in degrees Fahrenheit, so the Daily mean is
    step 2. They have no Buoys, because the chart did not keep the count. The seven-day averages
    made from them match the chart's later versions exactly (Apr. 27 and Aug. 8, 2024).
  - Mar. 29, 2024 to Jan. 12, 2025: the chart's own seven-day averages, with no Daily mean.
    They are kept as they are.

Jan. 13 to Feb. 28, 2025 is in none of these and is a gap.

    python -I tools/pull-lake-temperature.py                    since the last day on file, less REPULL_DAYS
    python -I tools/pull-lake-temperature.py --from 2025-03-01  ask the service again from a date
    python -I tools/pull-lake-temperature.py --recover          add the days of the March 2024 chart (no request to TERC)
    python -I tools/pull-lake-temperature.py --dry-run          print what would change, write nothing

Exits 1 without writing when a source does not answer, so a scheduled run fails in view.
"""
import argparse, io, json, os, sys, time, urllib.request
from datetime import date, datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, "..", "Sandbox.Web", "public", "data", "climate", "lake-temperature.json")
SERVICE = "https://tepfsail50.execute-api.us-west-2.amazonaws.com/v1/report/nasa-tb"
SOURCE = "https://tahoe.ucdavis.edu/lake-conditions"
CHART = "https://trpa-agency.github.io/ClimateResilienceDashboard/html/1.3.b_Lake_Temp.html"
RECOVER = ("https://raw.githubusercontent.com/trpa-agency/ClimateResilienceDashboard/"
           "6698b4b76935f500966eaf4981fae18548bad521/html/1.3.b_Lake_Temp.html")
TITLE = "Lake Tahoe mid-lake surface temperature, seven-day average of the daily mean, degrees Fahrenheit"
NOTE = ("Every row is the UC Davis TERC mid-lake buoys (tb1 to tb4, 0.5 m depth); tools/pull-lake-temperature.py keeps the file "
        "and its header has the method. Daily mean is the mean of the buoys over the UTC day, and Temperature is the mean of the "
        "daily means in the seven days ending on that date. Rows with Buoys (how many reported) are read from the TERC data "
        "service. Rows with a Daily mean and no Buoys are rebuilt from the readings in the Mar. 29, 2024 version of the Climate "
        f"Resilience Dashboard chart ({CHART}). Rows with no Daily mean are that chart's own seven-day averages.")
AGENT = {"user-agent": "ltinfo-angular-sandbox"}
BUOYS = (1, 2, 3, 4)
FIELD = "RBR_0p5_m"          # water temperature at 0.5 m, degrees Celsius
PLAUSIBLE = (0.0, 30.0)      # degrees Celsius; a reading outside this is a sensor fault
MIN_READINGS = 36            # of the 72 reading times in a day
MIN_DAYS = 4                 # of the seven days behind a charted value
REPULL_DAYS = 3              # days asked for again, for readings that arrive late
CHUNK_DAYS = 90              # one buoy for 92 days is 1.5 MB; the service fails past 6 MB
PAUSE = 2                    # seconds between requests
RETRY_AFTER = 30             # seconds before the one retry
FIRST_DAY = date(2025, 1, 13)  # the day after the chart's own values end


def fetch(buoy, start, end):
    """One buoy's readings from start to end, both included. One retry, then the error."""
    url = f"{SERVICE}?rptdate={start:%Y%m%d}&rptend={end:%Y%m%d}&id={buoy}"
    for attempt in (1, 2):
        try:
            req = urllib.request.Request(url, headers=AGENT)
            with urllib.request.urlopen(req, timeout=60) as r:
                body = json.load(r)
            if not isinstance(body, list):  # the service reports its own errors as an object, with a 200
                raise RuntimeError(str(body)[:200])
            return body
        except Exception as e:
            if attempt == 2:
                raise RuntimeError(f"buoy {buoy}, {start} to {end}: {type(e).__name__}: {e}") from e
            print(f"  buoy {buoy}, {start} to {end}: no answer ({type(e).__name__}), trying once more in {RETRY_AFTER} seconds")
            time.sleep(RETRY_AFTER)


def celsius(v):
    try:
        c = float(v)
    except (TypeError, ValueError):  # the service writes a missing reading as the text "None"
        return None
    return c if PLAUSIBLE[0] <= c <= PLAUSIBLE[1] else None


def daily_means(start, end):
    """Date to (daily mean in degrees Fahrenheit, buoys reporting) for each full-enough day."""
    at = {}  # reading time to {buoy: degrees Celsius}
    first = True
    chunk = start
    while chunk <= end:
        last = min(chunk + timedelta(days=CHUNK_DAYS - 1), end)
        for buoy in BUOYS:
            if not first:
                time.sleep(PAUSE)
            first = False
            rows = fetch(buoy, chunk, last)
            good = 0
            for row in rows:
                c = celsius(row.get(FIELD))
                if c is not None and row.get("TmStamp"):
                    at.setdefault(row["TmStamp"], {})[buoy] = c
                    good += 1
            print(f"  buoy {buoy}, {chunk} to {last}: {len(rows)} readings, {good} with a temperature")
        chunk = last + timedelta(days=1)

    days = {}  # date to ([mean across buoys at each reading time], {buoys seen})
    for stamp, by_buoy in at.items():
        means, seen = days.setdefault(stamp[:10], ([], set()))
        means.append(sum(by_buoy.values()) / len(by_buoy))
        seen.update(by_buoy)
    out = {}
    for day, (means, seen) in days.items():
        if len(means) >= MIN_READINGS:
            out[day] = (round(sum(means) / len(means) * 9 / 5 + 32, 2), len(seen))
    return out


def recovered():
    """Date to daily mean in degrees Fahrenheit, from the March 2024 version of the chart. Its one
    trace is the mean of the buoys at each reading time, in degrees Fahrenheit, a year of them."""
    try:
        req = urllib.request.Request(RECOVER, headers=AGENT)
        html = urllib.request.urlopen(req, timeout=90).read().decode("utf-8", "replace")
        # The page inlines the Plotly bundle, which has its own Plotly.newPlot text; the chart's call is the last.
        i = html.rfind("Plotly.newPlot(")
        trace = json.JSONDecoder().raw_decode(html[html.index(",", i) + 1:].lstrip())[0][0]
    except Exception as e:
        raise RuntimeError(f"the March 2024 chart: {type(e).__name__}: {e}") from e
    days = {}
    for x, y in zip(trace["x"], trace["y"]):
        if isinstance(y, (int, float)) and PLAUSIBLE[0] <= (y - 32) * 5 / 9 <= PLAUSIBLE[1]:
            days.setdefault(str(x)[:10], []).append(y)
    print(f"  the March 2024 chart: {sum(len(v) for v in days.values())} readings on {len(days)} days")
    return {day: round(sum(v) / len(v), 2) for day, v in days.items() if len(v) >= MIN_READINGS}


def charted(rows):
    """Sets Temperature on every row that has a Daily mean: the seven-day average ending that day."""
    daily = {r["Date"]: r["Daily mean"] for r in rows if r.get("Daily mean") is not None}
    for r in rows:
        if r.get("Daily mean") is None:
            continue
        day = date.fromisoformat(r["Date"])
        week = [daily[d] for d in ((day - timedelta(days=n)).isoformat() for n in range(7)) if d in daily]
        r["Temperature"] = round(sum(week) / len(week), 1) if len(week) >= MIN_DAYS else None


def main():
    ap = argparse.ArgumentParser(description="Append daily mid-lake buoy temperatures to lake-temperature.json.")
    ap.add_argument("--from", dest="start", type=date.fromisoformat, help="first day to ask for, YYYY-MM-DD")
    ap.add_argument("--to", dest="end", type=date.fromisoformat, help="last day to ask for (default: yesterday, UTC)")
    ap.add_argument("--recover", action="store_true", help="add the days of the March 2024 chart version; asks TERC for nothing")
    ap.add_argument("--dry-run", action="store_true", help="print what would change and write nothing")
    args = ap.parse_args()

    body = json.load(io.open(FILE, encoding="utf-8"))
    rows = {r["Date"]: r for r in body["rows"]}
    before = {d: dict(r) for d, r in rows.items()}
    kept = [d for d, r in rows.items() if r.get("Daily mean") is None]       # the chart's own values
    pulled = [d for d, r in rows.items() if r.get("Buoys") is not None]      # read from the service

    try:
        if args.recover:
            print("Reading the March 2024 version of the chart")
            for day, mean in recovered().items():
                if rows.get(day, {}).get("Buoys") is None:  # a day read from the service is never replaced
                    rows[day] = {"Date": day, "Daily mean": mean, "Temperature": None}
        else:
            floor = max(FIRST_DAY, date.fromisoformat(max(kept)) + timedelta(days=1)) if kept else FIRST_DAY
            yesterday = datetime.now(timezone.utc).date() - timedelta(days=1)
            end = min(args.end or yesterday, yesterday)
            start = args.start or (date.fromisoformat(max(pulled)) - timedelta(days=REPULL_DAYS) if pulled else floor)
            start = max(start, floor)
            if start > end:
                print(f"Nothing to ask for: the file runs through {max(rows)}.")
                return 0
            print(f"Asking for {start} to {end}, one buoy at a time")
            for day, (mean, buoys) in daily_means(start, end).items():
                if date.fromisoformat(day) >= floor:
                    rows[day] = {"Date": day, "Daily mean": mean, "Buoys": buoys, "Temperature": None}
    except RuntimeError as e:
        print(f"Stopped, nothing written. {e}")
        return 1

    out = [rows[d] for d in sorted(rows)]
    charted(out)
    added = sum(1 for r in out if r["Date"] not in before)
    changed = sum(1 for r in out if r["Date"] in before and r != before[r["Date"]])
    means = [r["Date"] for r in out if r.get("Daily mean") is not None]
    print(f"{added} days added, {changed} changed. {len(out)} rows, {out[0]['Date']} to {out[-1]['Date']}; "
          f"daily means on file through {max(means) if means else 'none'}.")
    if args.dry_run:
        for r in out[:3] + out[-3:]:
            print("  ", r)
        print("Dry run, nothing written.")
        return 0
    if not added and not changed:
        print("No change, file left as it is.")
        return 0

    body = {"title": TITLE, "source": SOURCE, "note": NOTE, "rows": out}
    io.open(FILE, "w", encoding="utf-8", newline="\n").write(json.dumps(body, indent=1, ensure_ascii=False) + "\n")
    print(f"Wrote {os.path.relpath(FILE, os.path.join(HERE, '..'))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
