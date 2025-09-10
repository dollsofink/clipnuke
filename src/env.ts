export interface OrchestratorConfig {
  forceElectron?: boolean;
  localRunnerUrl?: string;
  cloudRunnerUrl?: string;   // e.g., https://clipnuke.org/api/v1/puppet
  apiToken?: string;         // JWT token (Authorization: Bearer <token>)
  uploadsUrl?: string;       // e.g., https://clipnuke.org/api/v1/uploads
}
const cfg: OrchestratorConfig = {};
export function configureOrchestrator(partial: OrchestratorConfig){ Object.assign(cfg, partial); }
export function getOrchestratorConfig(): OrchestratorConfig { return { ...cfg }; }
export function isElectron(): boolean {
  try { if (typeof globalThis !== 'undefined' && (globalThis as any).process?.versions?.electron) return true; } catch {}
  try { if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) return true; } catch {}
  return !!cfg.forceElectron;
}
export function isExtension(): boolean { try { // @ts-ignore
  return typeof chrome !== 'undefined' && !!chrome.runtime && !!chrome.runtime.id; } catch {} return false; }
export function isNode(): boolean { try { return (typeof process !== 'undefined' && !!process.versions?.node && !isElectron()); } catch {} return false; }
