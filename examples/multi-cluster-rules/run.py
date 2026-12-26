"""Run an isolated, disposable two-Prometheus experiment."""

import secrets
import subprocess
from pathlib import Path


def run():
    name = "n9e-multi-" + secrets.token_hex(6)

    def compose(*args):
        subprocess.run(
            ["docker", "compose", "-f", "compose.yaml", "-p", name, *args],
            cwd=Path(__file__).resolve().parent,
            check=True,
        )

    print("Project", name, flush=True)
    try:
        compose("up", "-d")
        compose("exec", "-T", "n9e", "/app/n9e", "-version")
        compose("exec", "-T", "east", "sh", "-c", "prometheus --version | head -1")
        compose("exec", "-T", "lab", "python", "-u", "experiment.py")
    finally:
        compose("down", "-v", "--timeout", "5")


if __name__ == "__main__":
    run()
