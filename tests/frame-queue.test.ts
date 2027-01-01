import { expect, it, vi } from "vitest";

import { FrameQueue } from "../src/render/frame-queue";

function setup() {
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
    TIMEOUT_EXPIRED: 0x911b,
    fenceSync: vi.fn<WebGL2RenderingContext["fenceSync"]>(() => ({})),
    clientWaitSync: vi.fn<WebGL2RenderingContext["clientWaitSync"]>(() => 0x911b),
    deleteSync: vi.fn<WebGL2RenderingContext["deleteSync"]>(),
  } as const;
  return { gl, queue: new FrameQueue(gl) };
}

it("通常描画では完了通知を作らず、タイトルでは前の描画が終わるまで送らない", () => {
  const { queue, gl } = setup();
  expect(queue.ready(0, false)).toBe(true);
  queue.submitted();
  expect(gl.fenceSync).not.toHaveBeenCalled();
  expect(queue.ready(1, false)).toBe(true);
  queue.submitted();
  expect(queue.ready(1, false)).toBe(false);
  expect(queue.ready(0, false)).toBe(true);
  expect(gl.deleteSync).toHaveBeenCalledOnce();
});

it("戦闘では2枚目まで送り、最古の描画の完了を待ち時間ゼロで調べる", () => {
  const { queue, gl } = setup();
  for (let i = 0; i < 2; i++) {
    expect(queue.ready(2, false)).toBe(true);
    queue.submitted();
  }
  expect(queue.ready(2, false)).toBe(false);
  expect(gl.clientWaitSync).toHaveBeenCalledWith(gl.fenceSync.mock.results[0]?.value, 0, 0);
  expect(gl.clientWaitSync.mock.calls[0]?.[0]).toBe(gl.fenceSync.mock.results[0]?.value);
  expect(gl.deleteSync).not.toHaveBeenCalled();
  gl.clientWaitSync.mockReturnValueOnce(0x911c);
  expect(queue.ready(2, false)).toBe(true);
  queue.submitted();
  expect(queue.ready(2, false)).toBe(false);
  expect(gl.clientWaitSync.mock.lastCall?.[0]).toBe(gl.fenceSync.mock.results[1]?.value);
  expect(queue.ready(2, true)).toBe(true);
  expect(gl.deleteSync).toHaveBeenCalledTimes(3);
});

it("完了通知を作れない場合や確認に失敗した場合も画面を止めない", () => {
  const { queue, gl } = setup();
  gl.fenceSync.mockReturnValueOnce(null);
  expect(queue.ready(1, false)).toBe(true);
  queue.submitted();
  expect(queue.ready(1, false)).toBe(true);
  expect(gl.clientWaitSync).not.toHaveBeenCalled();
  queue.submitted();
  gl.clientWaitSync.mockReturnValueOnce(0x911d);
  expect(queue.ready(1, false)).toBe(true);
  expect(gl.deleteSync).toHaveBeenCalledOnce();
});
