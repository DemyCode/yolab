import { describe, expect, it } from "vitest";
import { hardwareDetail, hardwareLabel } from "./hardware";

const machine = {
  accelerator: "nvidia" as const,
  vram_gib: 24,
  ram_gib: 64,
  game_input: true,
};

describe("hardwareLabel", () => {
  it("names the accelerator a machine offers", () => {
    expect(hardwareLabel(machine)).toBe("NVIDIA GPU");
    expect(hardwareLabel({ ...machine, accelerator: "cpu" })).toBe("CPU only");
  });

  it("names a GPU that apps cannot compute on instead of calling the machine CPU only", () => {
    expect(hardwareLabel({ ...machine, accelerator: "nvidia-legacy" })).toBe(
      "Older NVIDIA GPU · games only",
    );
    expect(
      hardwareLabel({ ...machine, accelerator: "cpu", video_gpu: true }),
    ).toBe("GPU · video only");
  });

  it("says nothing for a machine that was never inspected rather than claiming CPU only", () => {
    expect(hardwareLabel(undefined)).toBeNull();
    expect(hardwareLabel({ ...machine, accelerator: null })).toBeNull();
  });
});

describe("hardwareDetail", () => {
  it("shows graphics memory before system memory", () => {
    expect(hardwareDetail(machine)).toBe("24 GB VRAM · 64 GB RAM");
  });

  it("names the processor first, so an ARM machine like a DGX Spark stands out", () => {
    expect(
      hardwareDetail({
        ...machine,
        arch: "arm64",
        vram_gib: null,
        ram_gib: 128,
      }),
    ).toBe("ARM · 128 GB RAM");
    expect(hardwareDetail({ ...machine, arch: "amd64" })).toBe(
      "x86 · 24 GB VRAM · 64 GB RAM",
    );
  });

  it("leaves out what is unknown", () => {
    expect(hardwareDetail({ ...machine, vram_gib: null })).toBe("64 GB RAM");
    expect(
      hardwareDetail({ ...machine, vram_gib: null, ram_gib: null }),
    ).toBeNull();
  });
});

describe("hardware labels for every accelerator", () => {
  it("names a GPU apps reach through Vulkan instead of printing the raw kind", () => {
    expect(hardwareLabel({ ...machine, accelerator: "vulkan" })).toBe(
      "Vulkan GPU",
    );
  });

  it("names AMD and Intel GPUs", () => {
    expect(hardwareLabel({ ...machine, accelerator: "amd" })).toBe("AMD GPU");
    expect(hardwareLabel({ ...machine, accelerator: "intel" })).toBe(
      "Intel GPU",
    );
  });

  it("says nothing about a machine that was never inspected", () => {
    expect(hardwareDetail(undefined)).toBeNull();
  });

  it("shows a processor kind it has no name for as the kernel reports it", () => {
    expect(
      hardwareDetail({
        ...machine,
        arch: "riscv64",
        vram_gib: null,
        ram_gib: null,
      }),
    ).toBe("riscv64");
  });
});

describe("a machine with a video-only GPU next to a compute GPU", () => {
  it("names the compute GPU, which is what apps run on", () => {
    expect(hardwareLabel({ ...machine, video_gpu: true })).toBe("NVIDIA GPU");
  });
});
