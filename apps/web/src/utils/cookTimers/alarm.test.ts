import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeAudioContext {
  static made: FakeAudioContext[] = [];
  state = "suspended";
  resume = vi.fn(async () => {
    this.state = "running";
  });

  constructor() {
    FakeAudioContext.made.push(this);
  }
}

describe("unlockAlarm", () => {
  let unlockAlarm: () => void;

  beforeEach(async () => {
    FakeAudioContext.made = [];
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.resetModules();
    ({ unlockAlarm } = await import("./alarm"));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("wakes the sound with the first tap and leaves it alone while it is ready", () => {
    unlockAlarm();
    unlockAlarm();
    expect(FakeAudioContext.made).toHaveLength(1);
    expect(FakeAudioContext.made[0].resume).toHaveBeenCalledTimes(1);
  });

  it("wakes it again after a call or a locked screen interrupted it", () => {
    unlockAlarm();
    FakeAudioContext.made[0].state = "interrupted";
    unlockAlarm();
    expect(FakeAudioContext.made[0].resume).toHaveBeenCalledTimes(2);
  });

  it("starts over when the browser closed it", () => {
    unlockAlarm();
    FakeAudioContext.made[0].state = "closed";
    unlockAlarm();
    expect(FakeAudioContext.made).toHaveLength(2);
  });
});
