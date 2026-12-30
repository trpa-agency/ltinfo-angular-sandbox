"""Writes made-up forest plot results, so the Forest Plot Network page can show how results will read.

No plot is installed, so there are no measurements. This draws 150 pretend plots (70 Sierran
mixed conifer, 40 Jeffrey pine, 40 red fir, the full design) from fixed random numbers, then
works out each chart the way the real results will be worked out, as the plot data schema in
TRPA's ForestHealth repository sets out
(plot-network-design/forms/Plot-Data-Schema-and-Calculations.md):

  - basal area per acre = 0.005454154 * trees per acre * QMD squared
  - seral stage from QMD: early under 5 inches, mid 5 to 25, late 25 and over
  - closed canopy at 50 percent crown cover and over, 40 percent in Jeffrey pine
  - stand density against the trees per acre and basal area limits for the forest type and
    seral stage (threshold: in plot-network-design/config.yaml)

The numbers mean nothing. Every file says so in its note, and every chart says so in its title.
The files hold counts and averages by forest type only: no plot, no coordinate.

When plots are measured and published as a service, point the page at the service and delete
this script and its four files.

    python -I tools/make-sample-plot-results.py
"""
import io, json, math, os, random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Sandbox.Web", "public", "data", "forest-plots")
SCHEMA = "https://github.com/trpa-agency/ForestHealth/blob/main/plot-network-design/forms/Plot-Data-Schema-and-Calculations.md"
NOTE = "Sample data for layout only. Made-up numbers, not measurements: no plot has been installed."
SEED = 20261230

# Forest type code, name, plots in the full design, and what the pretend stands are drawn around:
# median QMD in inches, crown cover in percent, and the share of crown cover that is gaps inside crowns.
TYPES = [
    ("SMC", "Sierran mixed conifer", 70, 13.0, 58, 0.16),
    ("JP", "Jeffrey pine", 40, 15.0, 41, 0.26),
    ("RF", "Red fir", 40, 16.0, 52, 0.22),
]
# threshold: in plot-network-design/config.yaml of the ForestHealth repository, read Dec. 30, 2026.
QMD_BREAKS_IN = (5, 25)
CLOSED_AT_PCT = {"JP": 40, "SMC": 50, "RF": 50}
TPA_MAX = {"JP": (200, 70, 55), "SMC": (300, 90, 75), "RF": (300, 100, 80)}  # early, mid, late
BA_MAX = {"JP": (30, 80, 100), "SMC": (40, 130, 180), "RF": (50, 175, 250)}
STAGES = ("Early", "Mid", "Late")
CLASSES = ("Early", "Mid open", "Mid closed", "Late open", "Late closed")
DENSITY = ("Within the limits", "Over a limit")


def pretend_plots():
    rng = random.Random(SEED)
    plots = []
    for code, name, count, qmd_median, cover_mean, gap_share in TYPES:
        for _ in range(count):
            qmd = max(2.0, rng.lognormvariate(math.log(qmd_median), 0.42))
            # Stands of larger trees hold fewer of them.
            tpa = min(450.0, max(10.0, 2600.0 / qmd ** 1.25 * rng.lognormvariate(0, 0.45)))
            crown = min(95.0, max(5.0, rng.gauss(cover_mean, 15)))
            effective = crown * (1 - min(0.6, max(0.02, rng.gauss(gap_share, 0.05))))
            stage = 0 if qmd < QMD_BREAKS_IN[0] else 1 if qmd < QMD_BREAKS_IN[1] else 2
            basal_area = 0.005454154 * tpa * qmd ** 2
            plots.append({
                "code": code, "type": name, "stage": stage, "tpa": tpa, "crown": crown, "effective": effective,
                "closed": crown >= CLOSED_AT_PCT[code],
                "within": tpa <= TPA_MAX[code][stage] and basal_area <= BA_MAX[code][stage],
            })
    return plots


def seral_class(plot):
    if plot["stage"] == 0:
        return "Early"
    return "%s %s" % (STAGES[plot["stage"]], "closed" if plot["closed"] else "open")


def write(name, title, rows):
    body = {"title": title, "source": SCHEMA, "note": NOTE, "rows": rows}
    path = os.path.join(OUT, name)
    io.open(path, "w", encoding="utf-8", newline="\n").write(json.dumps(body, indent=1) + "\n")
    print("wrote", os.path.relpath(path, os.path.join(HERE, "..")), len(rows), "rows")


def main():
    plots = pretend_plots()
    names = [name for _, name, *_ in TYPES]
    of_type = {name: [p for p in plots if p["type"] == name] for name in names}
    os.makedirs(OUT, exist_ok=True)

    write("sample-seral-stage.json", "Sample data: plots by seral stage and canopy cover",
          [{"ForestType": name, "Class": cls, "Plots": sum(1 for p in of_type[name] if seral_class(p) == cls)}
           for name in names for cls in CLASSES])

    write("sample-stand-density.json", "Sample data: plots within the stand density limits",
          [{"ForestType": name, "Result": label, "Plots": sum(1 for p in of_type[name] if p["within"] == (label == DENSITY[0]))}
           for name in names for label in DENSITY])

    trees = []
    for name in names:
        for index, stage in enumerate(STAGES):
            group = [p["tpa"] for p in of_type[name] if p["stage"] == index]
            if group:  # a forest type with no plot in a stage has no average to chart
                trees.append({"ForestType": name, "SeralStage": stage, "TreesPerAcre": round(sum(group) / len(group)), "Plots": len(group)})
    write("sample-trees-per-acre.json", "Sample data: average trees per acre by seral stage", trees)

    cover = []
    for name in names:
        for label, key in (("Crown cover", "crown"), ("Effective cover", "effective")):
            cover.append({"ForestType": name, "Measure": label, "Percent": round(sum(p[key] for p in of_type[name]) / len(of_type[name]), 1)})
    write("sample-canopy-cover.json", "Sample data: canopy cover measured two ways", cover)

    print("checks: %d pretend plots (%s); every file is counts or averages by forest type"
          % (len(plots), ", ".join("%s %d" % (name, len(of_type[name])) for name in names)))


if __name__ == "__main__":
    main()
