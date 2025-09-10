// /classes/shell-integration.js
import os from "node:os";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

/**
 * @typedef {Object} ShellIntegrationOptions
 * @property {string[]} [extensions=[".mp4", ".mov"]] File extensions to integrate.
 * @property {string} [ffmpegPath="ffmpeg"] Path or command name for ffmpeg.
 * @property {string} [appLabel="Convert to .gif"] Display text in menus.
 * @property {string} [winBatRel="ClipNuke/ConvertToGif.bat"] Relative to %LOCALAPPDATA% (Windows).
 * @property {string} [linuxScriptName="Convert_to_GIF"] Script name under ~/.local/share/nautilus/scripts.
 * @property {string} [macScriptName="convert-to-gif"] Script name installed to /usr/local/bin (or /opt/homebrew/bin).
 */

/**
 * Cross-platform shell integration for “Convert to GIF”.
 * - Windows: writes a .bat and a .reg (per-extension HKCR context menu).
 * - Linux: writes a user script into Nautilus/Nemo/Caja scripts dir.
 * - macOS: installs a CLI script and (best-effort) a Finder Quick Action.
 *
 * All write operations are explicit (no silent installs). Use `save*` to preview,
 * and `install*` to actually place/register on the machine.
 */
export class ShellIntegration {
  /**
   * @param {Partial<ShellIntegrationOptions>} [opts]
   */
  constructor(opts = {}) {
    /** @type {ShellIntegrationOptions} */
    this.opts = {
      extensions: [".mp4", ".mov"],
      ffmpegPath: "ffmpeg",
      appLabel: "Convert to .gif",
      winBatRel: "ClipNuke/ConvertToGif.bat",
      linuxScriptName: "Convert_to_GIF",
      macScriptName: "convert-to-gif",
      ...opts,
    };
  }

  /** @returns {"win"|"mac"|"linux"|"other"} */
  detectOS() {
    switch (process.platform) {
      case "win32": return "win";
      case "darwin": return "mac";
      case "linux": return "linux";
      default: return "other";
    }
  }

  /** @returns {string} A reliable LOCALAPPDATA path on Windows. */
  winLocalAppData() {
    const env = process.env;
    return env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  }

  // ---------- CONTENT GENERATORS ----------

  /**
   * Windows .bat that does the heavy lifting.
   * Uses %~dpn1 to keep same directory/name and outputs .gif next to source.
   * @returns {string}
   */
  generateWindowsBat() {
    const ffmpeg = this.opts.ffmpegPath || "ffmpeg";
    return [
      "@echo off",
      "setlocal",
      "set \"in=%~1\"",
      "if \"%in%\"==\"\" (",
      "  echo No input file",
      "  exit /b 2",
      ")",
      // ensure quotes & overwrite (-y)
      `"${ffmpeg}" -y -i "%in%" "%~dpn1.gif"`,
      "endlocal"
    ].join("\r\n") + "\r\n";
  }

  /**
   * Windows Registry (.reg) content per extension.
   * We register under HKCR\\SystemFileAssociations\\.<ext> so we don’t clobber progIDs.
   * The command invokes our .bat with \"%1\".
   * @returns {string}
   */
  generateWindowsReg() {
    const batAbs = path.join(this.winLocalAppData(), this.opts.winBatRel).replace(/\//g, "\\");
    const quotedBat = batAbs.replace(/\\/g, "\\\\"); // for .reg string literal safety (double escaping not needed but harmless)
    const lines = [
      "Windows Registry Editor Version 5.00",
      "",
    ];
    for (const raw of this.opts.extensions) {
      const ext = raw.startsWith(".") ? raw : "." + raw;
      const keyBase = `HKEY_CLASSES_ROOT\\SystemFileAssociations\\${ext}\\shell\\ConvertToGIF`;
      // Use cmd /c to execute our .bat with the file path as %1
      const command = `cmd.exe /c "\"${batAbs}\" \"%1\""`; // careful with quotes
      lines.push(
        `[${keyBase}]`,
        `@="${this.opts.appLabel.replace(/"/g, '\\"')}"`,
        "",
        `[${keyBase}\\command]`,
        `@="${command.replace(/"/g, '\\"')}"`,
        ""
      );
    }
    return lines.join("\r\n");
  }

  /**
   * Linux shell script for Nautilus/Nemo/Caja "Scripts" menu.
   * File managers pass selected files as args; we loop them.
   * @returns {string}
   */
  generateLinuxScript() {
    const ffmpeg = this.opts.ffmpegPath || "ffmpeg";
    return [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      "if [ $# -lt 1 ]; then",
      "  echo \"No input files provided\" >&2",
      "  exit 2",
      "fi",
      "for in_file in \"$@\"; do",
      "  out_file=\"${in_file%.*}.gif\"",
      `  "${ffmpeg}" -y -i "$in_file" "$out_file"`,
      "done"
    ].join("\n") + "\n";
  }

  /**
   * macOS shell script; place in /usr/local/bin or /opt/homebrew/bin.
   * Users can then create a Quick Action (or use Shortcuts) to call it.
   * @returns {string}
   */
  generateMacScript() {
    // Same as Linux, works fine via Quick Action or Service
    return this.generateLinuxScript();
  }

  // ---------- SAVE HELPERS (NO SIDE EFFECTS BESIDES WRITES) ----------

  /**
   * @param {string} absPath
   */
  async saveWindowsBat(absPath) {
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, this.generateWindowsBat(), "utf8");
    return absPath;
  }

  /**
   * @param {string} absPath
   */
  async saveWindowsReg(absPath) {
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, this.generateWindowsReg(), "utf8");
    return absPath;
  }

  /**
   * Writes Linux script to ~/.local/share/nautilus/scripts/Convert_to_GIF
   * and chmod +x.
   */
  async saveLinuxScript() {
    const scriptsDir = path.join(os.homedir(), ".local", "share", "nautilus", "scripts");
    await fs.mkdir(scriptsDir, { recursive: true });
    const file = path.join(scriptsDir, this.opts.linuxScriptName);
    await fs.writeFile(file, this.generateLinuxScript(), "utf8");
    await fs.chmod(file, 0o755);
    return file;
  }

  /**
   * Installs macOS CLI to /usr/local/bin or /opt/homebrew/bin (if present).
   * Returns the path used.
   */
  async saveMacScript() {
    const candidates = [
      "/usr/local/bin",
      "/opt/homebrew/bin",
    ];
    let targetDir = null;
    for (const c of candidates) {
      try {
        await fs.access(c);
        targetDir = c;
        break;
      } catch {}
    }
    targetDir = targetDir || "/usr/local/bin";
    const file = path.join(targetDir, this.opts.macScriptName);
    await fs.writeFile(file, this.generateMacScript(), "utf8");
    await fs.chmod(file, 0o755);
    return file;
  }

  // ---------- INSTALLERS (WILL TRY TO RUN SYSTEM COMMANDS) ----------

  /**
   * Install Windows:
   * - Writes the .bat to %LOCALAPPDATA%/ClipNuke/ConvertToGif.bat
   * - Writes a temp .reg and imports it via elevated PowerShell.
   * @returns {Promise<{bat:string, reg:string}>}
   */
  async installWindows() {
    if (this.detectOS() !== "win") throw new Error("Not on Windows");
    const batAbs = path.join(this.winLocalAppData(), this.opts.winBatRel);
    const regAbs = path.join(os.tmpdir(), `clipnuke-convertgif-${Date.now()}.reg`);
    await this.saveWindowsBat(batAbs);
    await this.saveWindowsReg(regAbs);

    // Elevate and import
    const ps = [
      "Start-Process",
      "-WindowStyle Hidden",
      "-Verb RunAs",
      "-FilePath", "\"cmd.exe\"",
      "-ArgumentList", `"/c reg import \"${regAbs.replace(/"/g, '\\"')}\""`
    ].join(" ");

    await this.execWindowsPowerShell(ps);
    return { bat: batAbs, reg: regAbs };
  }

  /**
   * Best-effort Linux install (Nautilus/Nemo/Caja Scripts menu).
   */
  async installLinux() {
    if (this.detectOS() !== "linux") throw new Error("Not on Linux");
    const file = await this.saveLinuxScript();
    return { script: file };
  }

  /**
   * macOS: install CLI script; attempt to seed a Quick Action via `osascript` (best effort).
   */
  async installMac() {
    if (this.detectOS() !== "mac") throw new Error("Not on macOS");
    const file = await this.saveMacScript();

    // Best-effort Quick Action seed (non-fatal if it fails)
    try {
      const osa = [
        'tell application "Shortcuts"',
        'try',
        // Shortcut name
        'set theName to "Convert to GIF (ClipNuke)"',
        'set theScript to "#!/bin/bash\\nfor f in \\"$@\\"; do \\"' + file.replace(/"/g, '\\"') + '\\" \\"$f\\"; done\\n"',
        // Create if not exists:
        'if not (exists shortcut theName) then',
        'make new shortcut with properties {name:theName}',
        'end if',
        // We can’t fully program its input type here reliably; leave as manual step.
        'end try',
        'end tell'
      ].join("\n");
      await this.exec("/usr/bin/osascript", ["-e", osa]);
    } catch { /* ignore */ }

    return { script: file };
  }

  // ---------- INTERNAL EXEC HELPERS ----------

  /**
   * @param {string} cmd
   * @param {string[]} args
   */
  exec(cmd, args) {
    return new Promise((resolve, reject) => {
      const child = spawn(cmd, args, { stdio: "inherit", shell: false });
      child.on("error", reject);
      child.on("exit", (code) => (code === 0 ? resolve(0) : reject(new Error(`${cmd} exited ${code}`))));
    });
  }

  /**
   * Run elevated PowerShell payload.
   * @param {string} psInline
   */
  execWindowsPowerShell(psInline) {
    return this.exec("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psInline]);
  }
}

export default ShellIntegration;
