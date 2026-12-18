"""Rebuild the download from tracked sources, including a portable diagram."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1]
NAME = "n9e-edge-v9.4.0"
FILES = [
    "README.md", "run.py", "configure.py", "fixture.py", "compose.yaml",
    "prometheus.yml", "evidence/pilot.txt", "evidence/run1.txt", "evidence/run2.txt",
]
IMAGE = "../../static/img/blog/prometheus-edge-network-partition.webp"


def main():
    out = SITE / "static/labs" / (NAME + ".zip")
    out.parent.mkdir(exist_ok=True)
    with ZipFile(out, "w") as bundle:
        for path in FILES + [IMAGE]:
            name = "architecture.webp" if path == IMAGE else path
            data = (HERE / path).read_bytes()
            if path == "README.md":
                data = data.replace(IMAGE.encode(), b"architecture.webp")
            bundle.writestr(ZipInfo(NAME + "/" + name), data, compress_type=ZIP_DEFLATED)
    print(out)


if __name__ == "__main__":
    main()
