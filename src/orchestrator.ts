import { isElectron, isExtension, getOrchestratorConfig } from "./env";

/** Universal job schema understood by all runners. */
export interface PuppeteerJob {
  siteKey: string;
  entityKey: string;
  op: "get"|"list"|"post"|"put"|"patch"|"delete";
  url?: string;
  payload?: any;
  cookies?: Array<{ name:string; value:string; domain?:string; path?:string }>;
  proxy?: string;
  har?: boolean | "session" | "navigation";
  contentScriptId?: string;
  pageScript?: string;
}

/** Standard result from a runner. */
export interface PuppeteerResult<T=any> {
  ok: boolean;
  data?: T;
  error?: string;
  meta?: Record<string, any>;
}

/**
 * Submit a Puppeteer job using the best available route.
 * - Electron: calls window.ClipNukeElectron.perform(job)
 * - Extension + localRunnerUrl: posts to http://localhost:41304/run
 * - Otherwise: posts to cloud runner at /api/v1/puppet/run with Authorization: Bearer <JWT>
 */
export async function submitPuppeteerJob<T=any>(job: PuppeteerJob): Promise<PuppeteerResult<T>> {
  const cfg = getOrchestratorConfig();

  if (isElectron()) {
    try {
      // @ts-ignore
      const bridge = (globalThis as any).ClipNukeElectron;
      if (bridge?.perform) return await bridge.perform(job);
    } catch (err:any) {
      return { ok:false, error:`Electron bridge failed: ${err?.message||String(err)}` };
    }
  }

  if (isExtension() && cfg.localRunnerUrl) {
    try {
      const r = await fetch(`${cfg.localRunnerUrl.replace(/\/+$/,'')}/run`, {
        method: "POST", headers: { "Content-Type":"application/json" },
        body: JSON.stringify(job)
      });
      const data = await r.json(); return data;
    } catch (err:any) { return { ok:false, error:`Local runner error: ${err?.message||String(err)}` }; }
  }

  if (cfg.cloudRunnerUrl) {
    try {
      const r = await fetch(`${cfg.cloudRunnerUrl.replace(/\/+$/,'')}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${cfg.apiToken||""}`
        },
        body: JSON.stringify(job)
      });
      const data = await r.json(); return data;
    } catch (err:any) { return { ok:false, error:`Cloud runner error: ${err?.message||String(err)}` }; }
  }

  return { ok:false, error:"No available runner route. Configure localRunnerUrl or cloudRunnerUrl." };
}
