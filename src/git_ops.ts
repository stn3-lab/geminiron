// Git and worktree helpers for isolated parallel local-executor runs.
//
// 1:1 port of `server/git_ops.py`, including the exact return field names so
// callers and the dashboard keep working unchanged.

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { safeRealpath } from "./utils";

export interface GitResult {
  returncode: number;
  stdout: string;
  stderr: string;
}

function runGit(cwd: string, args: string[], timeout = 30_000): GitResult {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout,
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    returncode: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

/** Approximate Python `str.splitlines()` for git output. */
function splitLines(text: string): string[] {
  if (text === "") {
    return [];
  }
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines.map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line));
}

/** Return the Git top-level directory for cwd, or null if not inside a repo. */
export function getRepoRoot(cwd: string): string | null {
  const res = runGit(cwd, ["rev-parse", "--show-toplevel"]);
  if (res.returncode !== 0) {
    return null;
  }
  const top = res.stdout.trim();
  return top ? safeRealpath(top) : null;
}

export function isGitRepo(cwd: string): boolean {
  return getRepoRoot(cwd) !== null;
}

function relativeInside(base: string, target: string): string | null {
  const rel = path.relative(base, target);
  if (rel === "") {
    return ".";
  }
  if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return null;
  }
  return rel;
}

export interface CreateWorktreeResult {
  repo_root: string;
  worktree_root: string;
  effective_cwd: string;
  branch: string;
  source_had_uncommitted_changes: boolean;
}

/** Create an isolated Git worktree from HEAD, preserving any subdirectory offset. */
export function createWorktree(
  cwd: string,
  worktreeRoot: string,
  branchName: string,
): CreateWorktreeResult {
  const repoRoot = getRepoRoot(cwd);
  if (repoRoot === null) {
    throw new Error(`Cannot create worktree: ${cwd} is not inside a Git repository.`);
  }

  const resolvedCwd = safeRealpath(cwd);
  const relSubpath = relativeInside(repoRoot, resolvedCwd) ?? ".";

  fs.mkdirSync(path.dirname(worktreeRoot), { recursive: true });
  const res = runGit(repoRoot, ["worktree", "add", "-b", branchName, worktreeRoot, "HEAD"]);
  if (res.returncode !== 0) {
    throw new Error(`git worktree add failed: ${res.stderr.trim() || res.stdout.trim()}`);
  }

  let effectiveCwd = safeRealpath(path.join(worktreeRoot, relSubpath));
  if (!fs.existsSync(effectiveCwd)) {
    effectiveCwd = safeRealpath(worktreeRoot);
  }

  const dirtyCheck = runGit(repoRoot, ["status", "--porcelain"]);
  const hasUncommittedInSource = dirtyCheck.stdout.trim().length > 0;

  return {
    repo_root: repoRoot,
    worktree_root: safeRealpath(worktreeRoot),
    effective_cwd: effectiveCwd,
    branch: branchName,
    source_had_uncommitted_changes: hasUncommittedInSource,
  };
}

export interface DiffSummary {
  is_git_repo: boolean;
  changed_files: string[];
  changed_files_total?: number;
  diff_stat: string;
  diff?: string;
  diff_truncated?: boolean;
}

/** Collect a concise changed-files list, diffstat, and optional bounded patch. */
export function getDiffSummary(cwd: string, includeDiff = false, maxLines = 250): DiffSummary {
  const repoRoot = getRepoRoot(cwd);
  if (repoRoot === null) {
    return { is_git_repo: false, changed_files: [], diff_stat: "" };
  }

  const statusRes = runGit(repoRoot, ["status", "--short"]);
  const changedFiles = splitLines(statusRes.stdout).filter((line) => line.trim() !== "");
  let statRes = runGit(repoRoot, ["diff", "HEAD", "--stat"]);
  let diffStat = statRes.stdout.trim();
  if (!diffStat) {
    statRes = runGit(repoRoot, ["diff", "--stat"]);
    diffStat = statRes.stdout.trim();
  }

  const result: DiffSummary = {
    is_git_repo: true,
    changed_files: changedFiles.slice(0, 80),
    changed_files_total: changedFiles.length,
    diff_stat: diffStat,
  };

  if (includeDiff) {
    let patchText = runGit(repoRoot, ["diff", "HEAD"]).stdout;
    if (!patchText) {
      patchText = runGit(repoRoot, ["diff"]).stdout;
    }
    const lines = splitLines(patchText);
    // `splitlines()` drops a trailing newline; treat an empty tail as no extra line.
    if (lines.length > maxLines) {
      result.diff = `${lines.slice(0, maxLines).join("\n")}\n... [truncated ${lines.length - maxLines} lines]`;
      result.diff_truncated = true;
    } else {
      result.diff = patchText;
      result.diff_truncated = false;
    }
  }

  return result;
}

export interface ApplyWorktreeResult {
  applied: boolean;
  error?: string;
  details?: string;
  message?: string;
  target_repo?: string;
  changed_files?: string[];
  diff_stat?: string;
}

/** Generate a binary patch from worktreeRoot (incl. untracked files) and apply it. */
export function applyWorktreeToRepo(worktreeRoot: string, targetRepoRoot: string): ApplyWorktreeResult {
  if (!fs.existsSync(worktreeRoot)) {
    return { applied: false, error: `Worktree directory not found: ${worktreeRoot}` };
  }

  // Record intent-to-add for untracked files so `git diff` captures new files.
  const untracked = runGit(worktreeRoot, ["ls-files", "--others", "--exclude-standard"]);
  const untrackedFiles = splitLines(untracked.stdout).filter((f) => f.trim() !== "");
  if (untrackedFiles.length > 0) {
    runGit(worktreeRoot, ["add", "-N", "--", ...untrackedFiles]);
  }

  let patchBytes: Buffer;
  try {
    const patchRes = spawnSync("git", ["diff", "--binary", "HEAD"], {
      cwd: worktreeRoot,
      timeout: 30_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    patchBytes = (patchRes.stdout as Buffer | null) ?? Buffer.alloc(0);
  } finally {
    if (untrackedFiles.length > 0) {
      runGit(worktreeRoot, ["reset", "--", ...untrackedFiles]);
    }
  }

  if (patchBytes.toString("utf8").trim() === "") {
    return { applied: false, message: "No changes found in worktree." };
  }

  const checkRes = spawnSync("git", ["apply", "--check", "-"], {
    cwd: targetRepoRoot,
    input: patchBytes,
    timeout: 30_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if ((checkRes.status ?? 1) !== 0) {
    const err = Buffer.isBuffer(checkRes.stderr)
      ? checkRes.stderr.toString("utf8").trim()
      : String(checkRes.stderr ?? "").trim();
    return {
      applied: false,
      error: "Patch conflict detected during git apply --check; target repo left untouched.",
      details: err,
    };
  }

  const applyRes = spawnSync("git", ["apply", "-"], {
    cwd: targetRepoRoot,
    input: patchBytes,
    timeout: 30_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if ((applyRes.status ?? 1) !== 0) {
    const err = Buffer.isBuffer(applyRes.stderr)
      ? applyRes.stderr.toString("utf8").trim()
      : String(applyRes.stderr ?? "").trim();
    return { applied: false, error: `git apply failed: ${err}` };
  }

  const summary = getDiffSummary(targetRepoRoot, false);
  return {
    applied: true,
    target_repo: targetRepoRoot,
    changed_files: summary.changed_files ?? [],
    diff_stat: summary.diff_stat ?? "",
  };
}

export interface RemoveWorktreeResult {
  cleaned: boolean;
  messages: string[];
}

/** Force-remove a Git worktree and its temporary local branch. */
export function removeWorktree(
  repoRoot: string,
  worktreeRoot: string,
  branchName: string | null = null,
): RemoveWorktreeResult {
  const messages: string[] = [];
  if (fs.existsSync(worktreeRoot)) {
    const res = runGit(repoRoot, ["worktree", "remove", "--force", worktreeRoot]);
    if (res.returncode === 0) {
      messages.push(`Removed worktree ${worktreeRoot}`);
    } else {
      messages.push(`Worktree remove warning: ${res.stderr.trim()}`);
    }
  } else {
    runGit(repoRoot, ["worktree", "prune"]);
    messages.push("Worktree already absent; pruned metadata.");
  }

  if (branchName) {
    const bres = runGit(repoRoot, ["branch", "-D", branchName]);
    if (bres.returncode === 0) {
      messages.push(`Deleted branch ${branchName}`);
    }
  }

  return { cleaned: true, messages };
}
