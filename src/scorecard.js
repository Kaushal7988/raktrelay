// Self-supervision scorecard.
// Twilio's own thesis: voice AI succeeds or fails between demo and trusted
// production. Every RaktRelay call is scored live and the failures are shown
// on the dashboard, not hidden.

function scoreCall(events) {
  const latencies = events.filter((e) => e.type === "response").map((e) => e.latencyMs);
  const avgLatency = latencies.length
    ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
    : null;
  const interruptions = events.filter((e) => e.type === "interruption");
  const interruptionsHandled = interruptions.filter((e) => e.handled).length;
  const languageSwitches = events.filter((e) => e.type === "language_switch").length;
  const completed = events.some((e) => e.type === "task_completed");
  const dropped = events.some((e) => e.type === "call_dropped");
  const recovered = events.some((e) => e.type === "call_recovered");

  let score = 100;
  if (avgLatency !== null && avgLatency > 1200) score -= Math.min(25, Math.round((avgLatency - 1200) / 100));
  score -= (interruptions.length - interruptionsHandled) * 10;
  if (!completed) score -= 30;
  if (dropped && !recovered) score -= 15;

  return {
    score: Math.max(0, score),
    avgLatencyMs: avgLatency,
    interruptions: interruptions.length,
    interruptionsHandled,
    languageSwitches,
    taskCompleted: completed,
    droppedAndRecovered: dropped && recovered,
  };
}

module.exports = { scoreCall };
