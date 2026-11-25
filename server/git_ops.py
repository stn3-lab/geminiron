"""Git and worktree helpers for isolated parallel local-executor runs."""

from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any


def _run_git(cwd: Path, args: list[str], timeout: int = 30) -> subprocess.CompletedProcess[str]:
    """Run a git subcommand safely without shell interpolation."""
    return subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )


def get_repo_root(cwd: Path) -> Path | None:
    """Return the Git top-level directory for cwd, or None if not inside a Git repo."""
    res = _run_git(cwd, ["rev-parse", "--show-toplevel"])
    if res.returncode != 0:
        return None
    top = res.stdout.strip()
    return Path(top).resolve() if top else None


def is_git_repo(cwd: Path) -> bool:
    """Check whether cwd resides inside a Git working tree."""
    return get_repo_root(cwd) is not None


def create_worktree(cwd: Path, worktree_root: Path, branch_name: str) -> dict[str, Any]:
    """Create an isolated Git worktree from HEAD and preserve any subdirectory offset."""
    repo_root = get_repo_root(cwd)
    if repo_root is None:
        raise ValueError(f"Cannot create worktree: {cwd} is not inside a Git repository.")

    resolved_cwd = cwd.resolve()
    try:
        rel_subpath = resolved_cwd.relative_to(repo_root)
    except ValueError:
        rel_subpath = Path(".")

    worktree_root.parent.mkdir(parents=True, exist_ok=True)
    res = _run_git(repo_root, ["worktree", "add", "-b", branch_name, str(worktree_root), "HEAD"])
    if res.returncode != 0:
        raise RuntimeError(f"git worktree add failed: {res.stderr.strip() or res.stdout.strip()}")

    effective_cwd = (worktree_root / rel_subpath).resolve()
    if not effective_cwd.exists():
        effective_cwd = worktree_root.resolve()

    dirty_check = _run_git(repo_root, ["status", "--porcelain"])
    has_uncommitted_in_source = bool(dirty_check.stdout.strip())

    return {
        "repo_root": str(repo_root),
        "worktree_root": str(worktree_root.resolve()),
        "effective_cwd": str(effective_cwd),
        "branch": branch_name,
        "source_had_uncommitted_changes": has_uncommitted_in_source,
    }


def get_diff_summary(cwd: Path, include_diff: bool = False, max_lines: int = 250) -> dict[str, Any]:
    """Collect concise changed-files list, diffstat, and optional bounded patch."""
    repo_root = get_repo_root(cwd)
    if repo_root is None:
        return {"is_git_repo": False, "changed_files": [], "diff_stat": ""}

    status_res = _run_git(repo_root, ["status", "--short"])
    changed_files = [line for line in status_res.stdout.splitlines() if line.strip()]
    stat_res = _run_git(repo_root, ["diff", "HEAD", "--stat"])
    diff_stat = stat_res.stdout.strip()
    if not diff_stat:
        stat_res = _run_git(repo_root, ["diff", "--stat"])
        diff_stat = stat_res.stdout.strip()

    result: dict[str, Any] = {
        "is_git_repo": True,
        "changed_files": changed_files[:80],
        "changed_files_total": len(changed_files),
        "diff_stat": diff_stat,
    }

    if include_diff:
        diff_res = _run_git(repo_root, ["diff", "HEAD"])
        patch_text = diff_res.stdout
        if not patch_text:
            patch_text = _run_git(repo_root, ["diff"]).stdout
        lines = patch_text.splitlines()
        if len(lines) > max_lines:
            result["diff"] = "\n".join(lines[:max_lines]) + f"\n... [truncated {len(lines) - max_lines} lines]"
            result["diff_truncated"] = True
        else:
            result["diff"] = patch_text
            result["diff_truncated"] = False

    return result


def apply_worktree_to_repo(worktree_root: Path, target_repo_root: Path) -> dict[str, Any]:
    """Generate a binary patch from worktree_root (including untracked files) and apply to target_repo_root."""
    if not worktree_root.exists():
        return {"applied": False, "error": f"Worktree directory not found: {worktree_root}"}

    # Record intent-to-add for untracked files so git diff captures new files cleanly.
    untracked = _run_git(worktree_root, ["ls-files", "--others", "--exclude-standard"])
    untracked_files = [f for f in untracked.stdout.splitlines() if f.strip()]
    if untracked_files:
        _run_git(worktree_root, ["add", "-N", "--", *untracked_files])

    try:
        patch_res = subprocess.run(
            ["git", "diff", "--binary", "HEAD"],
            cwd=str(worktree_root),
            capture_output=True,
            text=False,
            timeout=30,
            check=False,
        )
        patch_bytes = patch_res.stdout
    finally:
        if untracked_files:
            _run_git(worktree_root, ["reset", "--", *untracked_files])

    if not patch_bytes.strip():
        return {"applied": False, "message": "No changes found in worktree."}

    check_res = subprocess.run(
        ["git", "apply", "--check", "-"],
        cwd=str(target_repo_root),
        input=patch_bytes,
        capture_output=True,
        timeout=30,
        check=False,
    )
    if check_res.returncode != 0:
        err = check_res.stderr.decode("utf-8", errors="replace").strip()
        return {
            "applied": False,
            "error": "Patch conflict detected during git apply --check; target repo left untouched.",
            "details": err,
        }

    apply_res = subprocess.run(
        ["git", "apply", "-"],
        cwd=str(target_repo_root),
        input=patch_bytes,
        capture_output=True,
        timeout=30,
        check=False,
    )
    if apply_res.returncode != 0:
        err = apply_res.stderr.decode("utf-8", errors="replace").strip()
        return {"applied": False, "error": f"git apply failed: {err}"}

    summary = get_diff_summary(target_repo_root, include_diff=False)
    return {
        "applied": True,
        "target_repo": str(target_repo_root),
        "changed_files": summary.get("changed_files", []),
        "diff_stat": summary.get("diff_stat", ""),
    }


def remove_worktree(repo_root: Path, worktree_root: Path, branch_name: str | None = None) -> dict[str, Any]:
    """Force-remove a Git worktree and its temporary local branch."""
    messages: list[str] = []
    if worktree_root.exists():
        res = _run_git(repo_root, ["worktree", "remove", "--force", str(worktree_root)])
        if res.returncode == 0:
            messages.append(f"Removed worktree {worktree_root}")
        else:
            messages.append(f"Worktree remove warning: {res.stderr.strip()}")
    else:
        _run_git(repo_root, ["worktree", "prune"])
        messages.append("Worktree already absent; pruned metadata.")

    if branch_name:
        bres = _run_git(repo_root, ["branch", "-D", branch_name])
        if bres.returncode == 0:
            messages.append(f"Deleted branch {branch_name}")

    return {"cleaned": True, "messages": messages}
