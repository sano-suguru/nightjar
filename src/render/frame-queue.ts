type SyncContext = Pick<
  WebGL2RenderingContext,
  "clientWaitSync" | "deleteSync" | "fenceSync" | "SYNC_GPU_COMMANDS_COMPLETE" | "TIMEOUT_EXPIRED"
>;

export class FrameQueue {
  private readonly pending: WebGLSync[] = [];
  private limit = 0;

  constructor(private readonly gl: SyncContext) {}

  ready(limit: 0 | 1 | 2, force: boolean) {
    const { gl, pending } = this;
    if (force || limit !== this.limit) {
      for (const sync of pending) gl.deleteSync(sync);
      pending.length = 0;
      this.limit = limit;
    }
    const oldest = pending[0];
    if (!oldest || pending.length < limit) return true;
    if (gl.clientWaitSync(oldest, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(oldest);
    pending.shift();
    return true;
  }

  submitted() {
    if (!this.limit) return;
    const sync = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) this.pending.push(sync);
  }
}
