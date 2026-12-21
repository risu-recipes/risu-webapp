import { addTime, endedAgoMs, extensionSeconds, hasRunningTimers, isSounding, newTimer, noticeRinging, pauseTimer, remainingMs, resumeTimer, timerProgress, timerState } from "./cookTimer";

const T0 = 1_000_000;

describe("cook timers", () => {
  it("count down from the time they end at", () => {
    const timer = newTimer("t1", "s1", T0, 600);
    expect(timer).toMatchObject({ seconds: 600, totalSeconds: 600, runSeconds: 600, endsAt: T0 + 600_000, pausedLeft: null });
    expect(remainingMs(timer, T0 + 60_000)).toBe(540_000);
    expect(timerProgress(timer, T0 + 150_000)).toBeCloseTo(0.25);
    expect(remainingMs(timer, T0 + 700_000)).toBe(0);
  });

  it("run, ring once they end, and count as missed when they ended before the page was loaded", () => {
    const timer = newTimer("t1", "s1", T0, 60);
    expect(timerState(timer, T0 + 1000, T0)).toBe("running");
    expect(timerState(timer, T0 + 61_000, T0)).toBe("ringing");
    expect(timerState(timer, T0 + 61_000, T0 + 61_000)).toBe("missed");
    expect(endedAgoMs(timer, T0 + 72_000)).toBe(12_000);
  });

  it("sound for a minute after they end, and not when missed", () => {
    const timer = newTimer("t1", "s1", T0, 60);
    expect(isSounding(timer, T0 + 30_000, T0)).toBe(false);
    expect(isSounding(timer, T0 + 61_000, T0)).toBe(true);
    const [seen] = noticeRinging([timer], T0 + 60_000, T0);
    expect(isSounding(seen, T0 + 119_000, T0)).toBe(true);
    expect(isSounding(seen, T0 + 125_000, T0)).toBe(false);
    expect(isSounding(timer, T0 + 61_000, T0 + 61_000)).toBe(false);
  });

  it("sound for a minute from when the page first saw them ringing, not from when they ended", () => {
    const timer = newTimer("t1", "s1", T0, 60);
    // A tab in the background saw it only 50 s after it ended
    const [seen] = noticeRinging([timer], T0 + 110_000, T0);
    expect(seen.ringingSince).toBe(T0 + 110_000);
    expect(isSounding(seen, T0 + 165_000, T0)).toBe(true);
    expect(isSounding(seen, T0 + 171_000, T0)).toBe(false);
    // Noted once, and the same list when nothing is new
    const list = [seen];
    expect(noticeRinging(list, T0 + 120_000, T0)).toBe(list);
    expect(noticeRinging([timer], T0 + 30_000, T0)[0].ringingSince).toBeUndefined();
    expect(noticeRinging([timer], T0 + 110_000, T0 + 110_000)[0].ringingSince).toBeUndefined();
    // Run again and up again, it sounds for a new minute
    const again = addTime(seen, 60, T0 + 200_000);
    expect(isSounding(again, T0 + 300_000, T0)).toBe(true);
    expect(noticeRinging([again], T0 + 300_000, T0)[0].ringingSince).toBe(T0 + 300_000);
  });

  it("tell whether any timer still runs or is paused", () => {
    const timer = newTimer("t1", "s1", T0, 60);
    expect(hasRunningTimers([timer], T0 + 1000)).toBe(true);
    expect(hasRunningTimers([timer], T0 + 61_000)).toBe(false);
    expect(hasRunningTimers([pauseTimer(timer, T0 + 1000)], T0 + 900_000)).toBe(true);
    expect(hasRunningTimers([], T0)).toBe(false);
  });

  it("keep what is left while paused, and go on from there", () => {
    const paused = pauseTimer(newTimer("t1", "s1", T0, 600), T0 + 100_000);
    expect(paused).toMatchObject({ endsAt: null, pausedLeft: 500_000 });
    expect(timerState(paused, T0 + 900_000, T0)).toBe("paused");
    expect(remainingMs(paused, T0 + 900_000)).toBe(500_000);
    const resumed = resumeTimer(paused, T0 + 900_000);
    expect(resumed).toMatchObject({ endsAt: T0 + 1_400_000, pausedLeft: null });
    expect(resumeTimer(resumed, T0)).toBe(resumed);
    expect(pauseTimer(newTimer("t2", "s1", T0, 60), T0 + 61_000).pausedLeft).toBeNull();
  });

  it("add a minute to what is left while running or paused", () => {
    const running = addTime(newTimer("t1", "s1", T0, 600), 60, T0 + 1000);
    expect(running).toMatchObject({ totalSeconds: 660, runSeconds: 660, endsAt: T0 + 660_000 });
    const paused = addTime(pauseTimer(newTimer("t1", "s1", T0, 600), T0), 60, T0);
    expect(paused).toMatchObject({ totalSeconds: 660, pausedLeft: 660_000 });
  });

  it("run again for the added time once done, with a new progress bar", () => {
    const again = addTime(newTimer("t1", "s1", T0, 600), 60, T0 + 700_000);
    expect(again).toMatchObject({ totalSeconds: 660, runSeconds: 60, endsAt: T0 + 760_000 });
    expect(timerProgress(again, T0 + 700_000)).toBe(0);
  });

  it("offer half the rest of a range first, then up to its longer end, then a minute", () => {
    let timer = newTimer("t1", "s1", T0, 600, 900);
    expect(extensionSeconds(timer)).toBe(150);
    timer = addTime(timer, extensionSeconds(timer), T0 + 600_000);
    expect(timer.totalSeconds).toBe(750);
    expect(extensionSeconds(timer)).toBe(150);
    timer = addTime(timer, extensionSeconds(timer), T0 + 750_000);
    expect(timer.totalSeconds).toBe(900);
    expect(extensionSeconds(timer)).toBe(60);
    expect(extensionSeconds(newTimer("t2", "s1", T0, 600))).toBe(60);
  });

  it("offer what is left of a range after a minute was added while it ran", () => {
    const timer = addTime(newTimer("t1", "s1", T0, 600, 900), 60, T0);
    expect(extensionSeconds(timer)).toBe(240);
  });
});
