import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "../../instrumentation";

const { mulaiPenyapu, penanganWhatsApp } = vi.hoisted(() => ({ mulaiPenyapu: vi.fn(), penanganWhatsApp: {} }));
vi.mock("./penyapu", () => ({ mulaiPenyapu }));
vi.mock("./penangan-whatsapp", () => ({ penanganWhatsApp }));

describe("register penyapu", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it.each([["edge", "on"], ["nodejs", "off"], ["nodejs", undefined]])(
    "melewati runtime %s dengan SWEEPER_ENABLED=%s",
    async (runtime, flag) => {
      vi.stubEnv("NEXT_RUNTIME", runtime);
      vi.stubEnv("SWEEPER_ENABLED", flag);
      await register();
      expect(mulaiPenyapu).not.toHaveBeenCalled();
    },
  );

  it("memulai penyapu pada Node.js bila flag on", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SWEEPER_ENABLED", "on");
    await register();
    expect(mulaiPenyapu).toHaveBeenCalledExactlyOnceWith(penanganWhatsApp);
  });
});
