"""Run from any directory with Python 3.9+ and Docker Compose v2 or newer."""

import argparse
import os
import secrets
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--full", action="store_true", help="use the original 15m hold instead of 15s"
    )
    args = parser.parse_args()
    project = "n9e-migration-" + secrets.token_hex(6)
    hold = "15m" if args.full else "15s"
    print(f"Project {project}, for={hold}", flush=True)
    with tempfile.TemporaryDirectory(prefix="n9e-migration-") as folder:
        template = (HERE / "rule.yml.in").read_text(encoding="utf-8")
        # Prometheus runs as an unprivileged user.
        Path(folder).chmod(0o755)
        for team in ("team-a", "team-b"):
            data = template.replace("TEAM", team).replace("HOLD", hold)
            rule = Path(folder) / (team + ".yml")
            rule.write_text(data, encoding="utf-8")
            rule.chmod(0o644)

        def compose(*cmd):
            return subprocess.run(
                ["docker", "compose", "-p", project, "-f", "compose.yaml", *cmd],
                check=True,
                cwd=HERE,
                env=dict(os.environ, LAB_RULE_DIR=folder),
            )

        try:
            compose("up", "-d")
            compose("exec", "-T", "n9e", "/app/n9e", "-version")
            compose(
                "exec",
                "-T",
                "prom",
                "promtool",
                "check",
                "rules",
                "/rules/team-a.yml",
                "/rules/team-b.yml",
            )
            compose("exec", "-T", "lab", "python", "-u", "experiment.py", hold)
        finally:
            compose("down", "-v", "--timeout", "5")


if __name__ == "__main__":
    main()
