import { DI, ensurePackages } from "./di";
export abstract class ContentScriptBase<TFill = any, TScrape = any> {
  static id: string;
  static needs: string[] = [];
  protected ctx!: { di: typeof DI; packages: Record<string, any>; logger: (...args:any[])=>void };
  async init(ctx?: Partial<typeof this.ctx>): Promise<void> {
    const needs = (this.constructor as typeof ContentScriptBase).needs;
    const packages = await ensurePackages(needs);
    this.ctx = {
      di: DI,
      packages,
      logger: (...a:any[]) => console.log(`[CS:${(this.constructor as any).id}]`, ...a),
      ...(ctx||{})
    };
  }
  abstract detect(): Promise<boolean>;
  abstract scrape(): Promise<TScrape>;
  abstract fill(input: TFill): Promise<void>;
  abstract submit(): Promise<void>;
  async waitReady(selectorOrFn: string | (()=>Promise<any>)) {
    if (typeof selectorOrFn === "string") {
      const sel = selectorOrFn;
      await new Promise<void>((resolve, reject) => {
        const t = setInterval(() => { if (document.querySelector(sel)) { clearInterval(t); resolve(); } }, 50);
        setTimeout(() => { clearInterval(t); reject(new Error(`Timeout waiting for ${sel}`)); }, 20_000);
      });
    } else { await selectorOrFn(); }
  }
}
