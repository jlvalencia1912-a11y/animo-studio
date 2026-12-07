import type { TimerConfig, TimerMode, TimerState } from "../timer/types";

export interface LiveTimerRuntime {
  state: TimerState;
  elapsedMs: number;
  runningSince: number | null;
  offsetSeconds: number;
}

export function freshLiveTimer(): LiveTimerRuntime {
  return {
    state: "idle",
    elapsedMs: 0,
    runningSince: null,
    offsetSeconds: 0,
  };
}

export function getTimerMode(config: TimerConfig): TimerMode {
  return config.mode ?? "countdown";
}

export function elapsedMilliseconds(runtime: LiveTimerRuntime, now: number): number {
  const current =
    runtime.state === "running" && runtime.runningSince != null
      ? Math.max(0, now - runtime.runningSince)
      : 0;
  return Math.max(0, runtime.elapsedMs + current);
}

export function liveTimerDisplaySeconds(
  config: TimerConfig,
  runtime: LiveTimerRuntime,
  now: number,
): number {
  const elapsed = elapsedMilliseconds(runtime, now) / 1000;
  if (getTimerMode(config) === "countup") {
    return Math.max(0, Math.floor(elapsed + runtime.offsetSeconds));
  }
  return Math.max(0, Math.ceil(config.duration + runtime.offsetSeconds - elapsed));
}

export function effectiveTimerState(
  config: TimerConfig,
  runtime: LiveTimerRuntime,
  now: number,
): TimerState {
  if (
    (runtime.state === "running" || runtime.state === "paused") &&
    getTimerMode(config) !== "countup" &&
    liveTimerDisplaySeconds(config, runtime, now) <= 0
  ) {
    return "finished";
  }
  return runtime.state;
}
