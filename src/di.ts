export type PkgMap = Record<string, any>;
class DIContainer {
  private pkgs: PkgMap = {};
  provide(name: string, mod: any){ this.pkgs[name] = mod; }
  require<T=any>(name: string): T { if (!this.pkgs[name]) throw new Error(`DI: ${name} not found`); return this.pkgs[name]; }
  has(name: string){ return !!this.pkgs[name]; }
}
export const DI = new DIContainer();
export async function ensurePackages(names: string[]): Promise<PkgMap> {
  const out: PkgMap = {};
  for (const n of names) {
    // @ts-ignore
    const g = (globalThis as any).ClipNukePkgs || ((globalThis as any).ClipNukePkgs = {});
    if (!g[n]) {
      // @ts-ignore
      const url = (typeof chrome !== 'undefined' && chrome.runtime?.getURL) ? chrome.runtime.getURL(`pkgs/${n}.js`) : `./pkgs/${n}.js`;
      const mod = await import(/* @vite-ignore */ url);
      g[n] = mod.default || mod;
    }
    out[n] = g[n];
  }
  return out;
}
