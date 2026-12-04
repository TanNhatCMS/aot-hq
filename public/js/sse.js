// SSE client with exponential-backoff reconnect. Real server-sent events only;
// when the stream drops, the HUD shows the state instead of faking data.
export class SSEClient {
  constructor(url, handlers, onStatus) {
    this.url = url;
    this.handlers = handlers;
    this.onStatus = onStatus;
    this.source = null;
    this.attempt = 0;
    this.stopped = false;
    this.timer = null;
  }

  connect() {
    if (this.stopped) return;
    this.setStatus("connecting");
    const source = new EventSource(this.url);
    this.source = source;

    source.onopen = () => {
      this.attempt = 0;
      this.setStatus("live");
    };
    source.onerror = () => {
      source.close();
      if (this.stopped) return;
      this.setStatus("down");
      const delay = Math.min(1000 * 2 ** this.attempt, 30000);
      this.attempt += 1;
      this.timer = setTimeout(() => this.connect(), delay);
    };
    for (const [name, fn] of Object.entries(this.handlers)) {
      source.addEventListener(name, (event) => {
        if (event.data === "</stream>") return;
        try {
          fn(JSON.parse(event.data));
        } catch (err) {
          console.error("bad SSE payload", name, err);
        }
      });
    }
  }

  setStatus(state) {
    if (this.onStatus) this.onStatus(state);
  }

  /** Drop the current stream and start a fresh one (fresh snapshot). */
  reconnect() {
    if (this.source) this.source.close();
    if (this.timer) clearTimeout(this.timer);
    this.attempt = 0;
    this.connect();
  }

  close() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.source) this.source.close();
  }
}
