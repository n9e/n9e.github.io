"""Build and verify a deterministic download. Only the listed public files are shipped."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
NAME = "prometheus-multi-cluster-v9.4.1"
FILES = (
    "README.md",
    "compose.yaml",
    "east.yml",
    "west.yml",
    "rule.yml",
    "run.py",
    "fixture.py",
    "configure.py",
    "experiment.py",
    "evidence/run1.txt",
    "evidence/run2.txt",
)


def main():
    sources = {name: (HERE / name).read_bytes() for name in FILES}
    for name, data in sources.items():
        if (
            name.startswith("evidence/")
            and b"PASS: one rule ID, two sources, 2 + 4 + 2 deliveries" not in data
        ):
            raise ValueError(f"Missing a complete run in {name}")
    path = HERE.parents[1] / "static/labs" / f"{NAME}.zip"
    path.parent.mkdir(exist_ok=True)
    with ZipFile(path, "w") as bundle:
        for name, data in sources.items():
            # The Prometheus containers read bind-mounted configs as non-root users.
            entry = ZipInfo(f"{NAME}/{name}")
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, data, compress_type=ZIP_DEFLATED)
    with ZipFile(path) as bundle:
        assert bundle.testzip() is None
        assert all(bundle.read(f"{NAME}/{name}") == data for name, data in sources.items())
    print(path)


if __name__ == "__main__":
    main()
