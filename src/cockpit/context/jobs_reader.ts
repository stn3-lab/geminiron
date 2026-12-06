// Job metadata / stdout telemetry scanning, split out of the monitor class.

import * as fs from "node:fs";
import * as path from "node:path";
import { Dict, Signature } from "./types";
import { epoch, isDir, isFile, isRecord, sameSignature, sortedEntries, statSignature, text } from "./helpers";
import { ContextMonitorState } from "./state";

export class JobTelemetryMonitor extends ContextMonitorState {
  protected readonly _jobMetaCache = new Map<
    string,
    { signature: Signature; data: Dict }
  >();
  protected readonly _stdoutCache = new Map<
    string,
    { signature: Signature; telemetry: Dict }
  >();

  // -- job aggregation ---------------------------------------------------

  protected _readJsonCached(target: string): Dict | null {
    const signature = statSignature(target);
    if (!signature) {
      this._jobMetaCache.delete(target);
      return null;
    }
    const cached = this._jobMetaCache.get(target);
    if (cached && sameSignature(cached.signature, signature)) {
      return cached.data;
    }
    let data: unknown;
    try {
      data = JSON.parse(fs.readFileSync(target, "utf8"));
    } catch {
      return null;
    }
    if (!isRecord(data)) {
      return null;
    }
    this._jobMetaCache.set(target, { signature, data });
    return data;
  }

  protected _jobTelemetry(jobDir: string, meta: Dict, executor: string): Dict {
    const tele = meta.telemetry;
    if (isRecord(tele)) {
      return tele;
    }
    const stdout = meta.stdout_path || path.join(jobDir, "stdout.log");
    const target = String(stdout);
    const signature = statSignature(target);
    if (!signature) {
      return {};
    }
    const cached = this._stdoutCache.get(target);
    if (cached && sameSignature(cached.signature, signature)) {
      return cached.telemetry;
    }
    let telemetryData: Dict = {};
    try {
      const analysis = this._analyzeStdout(target, executor || null);
      telemetryData = analysis.telemetry || {};
    } catch {
      telemetryData = {};
    }
    this._stdoutCache.set(target, { signature, telemetry: telemetryData });
    return telemetryData;
  }

  protected _scanJobsDir(jobsDir: string): Dict[] {
    if (!isDir(jobsDir)) {
      return [];
    }
    const jobs: Dict[] = [];
    for (const jobName of sortedEntries(jobsDir, (entry) => isDir(path.join(jobsDir, entry)))) {
      const jobDir = path.join(jobsDir, jobName);
      let metaPath = path.join(jobDir, "meta.json");
      if (!isFile(metaPath)) {
        metaPath = path.join(jobDir, "job.json");
      }
      const meta = this._readJsonCached(metaPath);
      if (!meta || Object.keys(meta).length === 0) {
        continue;
      }
      const executor = text(meta.executor) || path.basename(path.dirname(metaPath)).split("-")[0];
      const created = epoch(meta.created_at);
      const started = epoch(meta.started_at);
      const startEpoch = started !== null ? started : created;
      jobs.push({
        job_id: text(meta.job_id) || jobName,
        executor,
        model: text(meta.resolved_model) || text(meta.model) || text(meta.requested_model),
        project_root: text(meta.project_root) || null,
        project_name: text(meta.project_name),
        origin_conversation_id: text(meta.origin_conversation_id) || null,
        status: text(meta.status),
        start_epoch: startEpoch,
        telemetry: this._jobTelemetry(jobDir, meta, executor),
      });
    }
    return jobs;
  }

  protected _scanJobs(): Dict[] {
    return this._scanJobsDir(path.join(this.stateDir, "jobs"));
  }
}

