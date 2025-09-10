import { submitPuppeteerJob, PuppeteerResult } from "./orchestrator";

/** Entity API interface for CRUD/scrape. */
export interface EntityAPI<TGet=any, TCreate=any, TUpdate=any> {
  get(input: any, ctx?: any): Promise<PuppeteerResult<TGet>>;
  list?(input?: any, ctx?: any): Promise<PuppeteerResult<TGet[]>>;
  post?(input: TCreate, ctx?: any): Promise<PuppeteerResult<any>>;
  put?(input: TUpdate & { id: string }, ctx?: any): Promise<PuppeteerResult<any>>;
  patch?(input: Partial<TUpdate> & { id: string }, ctx?: any): Promise<PuppeteerResult<any>>;
  delete?(input: { id: string }, ctx?: any): Promise<PuppeteerResult<any>>;
  scrape?(input: any, ctx?: any): Promise<PuppeteerResult<TGet>>;
}

/** Internal site registry. */
type SiteRegistry = Record<string, Record<string, EntityAPI<any, any, any>>>;
const sitesRegistry: SiteRegistry = {};

/** ClipNuke Fluent API facade. */
export const ClipNuke: any = {
  /** Register a site's entity map (e.g., { video: videoEntity, performer: perfEntity }) */
  registerSite(siteKey: string, entities: Record<string, EntityAPI<any, any, any>>) {
    sitesRegistry[siteKey] = entities;
  },
  /** Accessor: ClipNuke.sites.<Site>.<Entity>.<method>(...) */
  sites: new Proxy({}, {
    get(_t, siteKey: string) {
      return new Proxy({}, {
        get(_t2, entityKey: string) {
          const entity = sitesRegistry[siteKey]?.[entityKey];
          if (!entity) throw new Error(`Entity not registered: ${String(siteKey)}.${String(entityKey)}`);
          return entity;
        }
      });
    }
  })
};

/** Helper to create a default puppeteer-backed EntityAPI. */
export function makePuppetEntity(siteKey: string, entityKey: string, routes: Record<string, (input: any)=>string>): EntityAPI {
  return {
    async get(input)   { return await submitPuppeteerJob({ siteKey, entityKey, op: "get",   url: routes.get?.(input), payload: input }); },
    async list(input)  { return await submitPuppeteerJob({ siteKey, entityKey, op: "list",  url: routes.list?.(input), payload: input }); },
    async post(input)  { return await submitPuppeteerJob({ siteKey, entityKey, op: "post",  url: routes.post?.(input), payload: input }); },
    async put(input)   { return await submitPuppeteerJob({ siteKey, entityKey, op: "put",   url: routes.put?.(input), payload: input }); },
    async patch(input) { return await submitPuppeteerJob({ siteKey, entityKey, op: "patch", url: routes.patch?.(input), payload: input }); },
    async delete(input){ return await submitPuppeteerJob({ siteKey, entityKey, op: "delete",url: routes.delete?.(input), payload: input }); },
    async scrape(input) { return await submitPuppeteerJob({ siteKey, entityKey, op: "get",  url: routes.get?.(input), payload: input }); }
  };
}
