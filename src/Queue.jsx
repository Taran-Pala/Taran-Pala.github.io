
let queue = Promise.resolve();
let blockedUntil = 0;

function parseRetryDelayMs(err) {
  const text = String(err?.message ?? err ?? "");
  const match = text.match(/retry in (\d+(\.\d+)?)s/i);
  return match ? Math.ceil(parseFloat(match[1]) * 1000) + 300 : null;
}

export function callGemini(fn) {
  const run = async () => {
    const wait = blockedUntil - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));

    try {
      return await fn();
    } catch (err) {
      const text = String(err?.message ?? err);
      const isQuotaError = err?.code === "too_many_requests" || /quota exceeded/i.test(text);
      if (!isQuotaError) throw err;

      const delay = parseRetryDelayMs(err) ?? 15000;
      blockedUntil = Date.now() + delay; // blocks every OTHER queued call too, not just this one
      await new Promise((r) => setTimeout(r, delay));
      return await fn(); // exactly one retry, after the shared block clears
    }
  };

  const result = queue.then(run, run);
  queue = result.catch(() => {}); // one failure shouldn't jam the queue for the next caller
  return result;
}