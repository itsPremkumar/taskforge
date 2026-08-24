#!/usr/bin/env python3
"""
TaskForge QA Harness.

Validates the TaskForge project by running:
1. TypeScript compilation checks for all packages
2. SDK unit tests (vitest)
3. CLI self-test with real asserts
4. GitHub App self-test with real asserts
5. Examples verification script

Usage:
  python scripts/qa_harness.py <dir>

Exit code 0 = all checks pass, non-zero = failure.
"""

import subprocess
import sys
import platform
from pathlib import Path


def run_check(name: str, command: str, cwd: str, timeout: int = 120) -> bool:
    """Run a check command (as a shell string) and report results."""
    print(f"\n{'='*60}")
    print(f"CHECK: {name}")
    print(f"  CMD: {command}")
    print(f"  CWD: {cwd}")
    print(f"{'='*60}")

    shell_flag = platform.system() == "Windows"

    try:
        result = subprocess.run(
            command,
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=timeout,
            shell=shell_flag,
        )
    except subprocess.TimeoutExpired:
        print(f"  FAIL: timed out after {timeout}s")
        return False
    except FileNotFoundError as e:
        print(f"  FAIL: command not found: {e}")
        return False
    except Exception as e:
        print(f"  FAIL: {e}")
        return False

    if result.stdout:
        print(result.stdout[-3000:])
    if result.stderr:
        print(f"  STDERR: {result.stderr[-1500:]}")

    if result.returncode == 0:
        print(f"  PASS (exit {result.returncode})")
        return True
    else:
        print(f"  FAIL (exit {result.returncode})")
        return False


def main():
    if len(sys.argv) < 2:
        print("Usage: python scripts/qa_harness.py <project-dir>")
        sys.exit(1)

    project_dir = Path(sys.argv[1]).resolve()
    if not project_dir.exists():
        print(f"Error: directory does not exist: {project_dir}")
        sys.exit(1)

    print(f"TaskForge QA Harness")
    print(f"Project directory: {project_dir}")
    print(f"Platform: {platform.system()}")

    all_passed = True
    core_dir = project_dir / "packages" / "core"
    cli_dir = project_dir / "packages" / "cli"
    app_dir = project_dir / "packages" / "github-app"

    # Check 1: Core engine compiles
    all_passed &= run_check(
        "Core engine TypeScript compilation",
        "npx tsc --build --noEmit",
        str(core_dir),
    )

    # Check 2: Core + GitHub App unit tests (vitest)
    all_passed &= run_check(
        "Core + GitHub App unit tests (vitest)",
        "npx vitest run --root ../../",
        str(core_dir),
    )

    # Check 3: CLI builds
    all_passed &= run_check(
        "CLI TypeScript compilation",
        "npx tsc --build --noEmit",
        str(cli_dir),
    )

    # Check 4: GitHub App compiles
    all_passed &= run_check(
        "GitHub App TypeScript compilation",
        "npx tsc --build --noEmit",
        str(app_dir),
    )

    # Check 5: CLI self-test
    cli_js = cli_dir / "dist" / "cli.js"
    if cli_js.exists():
        all_passed &= run_check(
            "CLI self-test",
            f"node \"{cli_js}\"",
            str(project_dir),
        )
    else:
        run_check("Build CLI", "npx tsc --build", str(cli_dir))
        all_passed &= run_check(
            "CLI self-test",
            f"node \"{cli_dir / 'dist' / 'cli.js'}\" self-test",
            str(cli_dir),
        )

    # Check 6: GitHub App self-test
    app_self_test = app_dir / "dist" / "self-test.js"
    if app_self_test.exists():
        all_passed &= run_check(
            "GitHub App self-test",
            f"node \"{app_self_test}\"",
            str(project_dir),
        )
    else:
        run_check("Build GitHub App", "npx tsc --build", str(app_dir))
        all_passed &= run_check(
            "GitHub App self-test",
            "node dist/self-test.js",
            str(app_dir),
        )

    # Check 7: Examples verification
    verify_script = project_dir / "scripts" / "verify-examples.mjs"
    if verify_script.exists():
        all_passed &= run_check(
            "Examples verification",
            f"node \"{verify_script}\"",
            str(project_dir),
        )

    # Summary
    print(f"\n{'='*60}")
    if all_passed:
        print("ALL CHECKS PASSED")
        sys.exit(0)
    else:
        print("SOME CHECKS FAILED")
        sys.exit(1)


if __name__ == "__main__":
    main()
