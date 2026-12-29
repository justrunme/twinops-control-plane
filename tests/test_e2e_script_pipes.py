"""Regression tests for shell checks that used to fail with SIGPIPE under pipefail."""

from __future__ import annotations

import os
import re
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
NL = chr(10)

SIMPLE_CLUSTER_SCRIPTS = [
    "operator_job_e2e.sh",
    "operator_oci_s3_e2e.sh",
    "operator_incluster_e2e.sh",
]
FUNCTION_CLUSTER_SCRIPTS = [
    "operator_artifact_e2e.sh",
    "operator_kind_demo.sh",
    "operator_plm_e2e.sh",
]

FAKE_TOOL = """#!/usr/bin/env bash
if [[ "$1 $2" == "create cluster" ]]; then
  echo created >> "$FAKE_CALLS"
  exit 0
fi
cat "$FAKE_DATA"
exit "$FAKE_RC"
"""


def run_snippet(
    tmp_path: Path,
    snippet: str,
    output: str,
    returncode: int = 0,
    provider: str = "kind",
) -> subprocess.CompletedProcess[str]:
    data = tmp_path / "output"
    data.write_text(output)
    bindir = tmp_path / "bin"
    bindir.mkdir()
    tool = bindir / "fake"
    tool.write_text(FAKE_TOOL)
    tool.chmod(0o755)
    for name in ("kubectl", "kind", "k3d"):
        (bindir / name).symlink_to(tool)
    env = dict(
        os.environ,
        PATH=f"{bindir}{os.pathsep}{os.environ['PATH']}",
        FAKE_DATA=str(data),
        FAKE_RC=str(returncode),
        FAKE_CALLS=str(tmp_path / "calls"),
        CLUSTER_NAME="twinops-test",
        NAMESPACE="twinops-system",
        TWIN="assembly-line-a",
        OUT_CM="result",
        PROVIDER=provider,
    )
    return subprocess.run(
        ["bash", "-c", "set -euo pipefail" + NL + snippet],
        env=env,
        text=True,
        capture_output=True,
        timeout=20,
    )


def between(script: str, start: str, end: str) -> str:
    text = (SCRIPTS / script).read_text()
    a = text.index(start)
    b = text.index(end, a) + len(end)
    return text[a:b]


def filler() -> str:
    return "".join(f"other-cluster-{i}{NL}" for i in range(20000))


def test_scripts_do_not_pipe_into_early_exiting_commands() -> None:
    pattern = re.compile(
        r"(?<![|])[|](?![|])" + "[ ]*" + r"(?:grep[ ]+(?:-[A-Za-z]*q|--quiet|--silent)|head[ ])"
    )
    found = []
    for script in sorted(SCRIPTS.glob("*.sh")):
        for number, line in enumerate(script.read_text().splitlines(), 1):
            if not line.lstrip().startswith("#") and pattern.search(line):
                found.append(f"{script.name}:{number}: {line.strip()}")
    assert found == []


@pytest.mark.parametrize(
    ("script", "marker"),
    [
        ("operator_job_e2e.sh", "RESULT_CMS="),
        ("operator_artifact_e2e.sh", "OUT_CM_DIGEST="),
    ],
)
@pytest.mark.parametrize(
    ("output", "returncode", "success"),
    [
        ("configmap/result" + NL, 0, True),
        (filler(), 0, True),
        ("", 0, False),
        ("", 3, False),
        ("configmap/result" + NL, 3, False),
    ],
)
def test_configmap_checks_fail_on_empty_output_or_kubectl_error(
    tmp_path: Path, script: str, marker: str, output: str, returncode: int, success: bool
) -> None:
    snippet = between(script, marker, NL + "fi" + NL)
    result = run_snippet(tmp_path, snippet, output, returncode)
    assert (result.returncode == 0) is success, result.stderr
    if returncode:
        assert result.returncode == returncode


@pytest.mark.parametrize("script", SIMPLE_CLUSTER_SCRIPTS)
@pytest.mark.parametrize(
    ("present", "returncode"),
    [(True, 0), (False, 0), (True, 2)],
)
def test_kind_cluster_reuse(tmp_path: Path, script: str, present: bool, returncode: int) -> None:
    snippet = between(script, "if ! EXISTING_CLUSTERS=", NL + "fi" + NL)
    first = "twinops-test" if present else "twinops-test-other"
    result = run_snippet(tmp_path, snippet, first + NL + filler(), returncode)
    assert result.returncode == 0, result.stderr
    created = (tmp_path / "calls").exists()
    assert created is (not present or returncode != 0)


@pytest.mark.parametrize("script", FUNCTION_CLUSTER_SCRIPTS)
@pytest.mark.parametrize("provider", ["kind", "k3d"])
@pytest.mark.parametrize(
    ("present", "returncode"),
    [(True, 0), (False, 0), (True, 2)],
)
def test_cluster_exists_function(
    tmp_path: Path, script: str, provider: str, present: bool, returncode: int
) -> None:
    snippet = between(script, "cluster_exists() {", NL + "}" + NL)
    snippet += NL + "if cluster_exists; then echo yes; else echo no; fi" + NL
    name = "twinops-test" if present else "other"
    output = '[{"name":"' + name + '"}]' if provider == "k3d" else name
    result = run_snippet(tmp_path, snippet, output + NL + filler(), returncode, provider)
    assert result.returncode == 0, result.stderr
    expected = "yes" if present and returncode == 0 else "no"
    assert result.stdout.strip() == expected
