/*
 * Copyright 2026 MARLINK TRADING SRL (YounndAI)
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { baseName, winPath } from './core'
import { t } from './i18n/index'

const RAISE_FOLDER = [
  '$p = $env:SP_OPEN_PATH',
  '$sh = New-Object -ComObject Shell.Application',
  'function Find { $sh.Windows() | Where-Object { $_.LocationURL -and ([uri]$_.LocationURL).LocalPath.TrimEnd([char]92) -ieq $p.TrimEnd([char]92) } | Select-Object -First 1 }',
  '$w = Find',
  'if (-not $w) { Start-Process explorer.exe -ArgumentList ([char]34 + $p + [char]34); for ($i = 0; $i -lt 20 -and -not $w; $i++) { Start-Sleep -Milliseconds 150; $w = Find } }',
  "Add-Type -Namespace SP -Name W -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(System.IntPtr h); [DllImport(\"user32.dll\")] public static extern bool ShowWindow(System.IntPtr h, int c);'",
  'if ($w) { [SP.W]::ShowWindow([System.IntPtr]$w.HWND, 9) | Out-Null; [SP.W]::SetForegroundWindow([System.IntPtr]$w.HWND) | Out-Null; exit 0 } else { exit 2 }',
].join('; ')

export type OpenOs = 'windows' | 'mac' | 'linux'
export async function openOs($: any): Promise<OpenOs> {
  const os = String((await $.env.get('OS').catch(() => '')) ?? '')
  if (/windows/i.test(os)) return 'windows'
  const info: any = await Promise.resolve().then(() => $.session.info()).catch(() => null)
  const plat = String(info?.platform ?? '')
  if (plat === 'windows') return 'windows'
  if (plat === 'linux' || plat === 'wsl') return 'linux'
  return 'mac'
}

export async function openFolder($: any, path: string) {
  if ((await openOs($)) !== 'windows') return openPath($, path)
  const r: any = await $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', RAISE_FOLDER], { timeoutMs: 8_000, env: { SP_OPEN_PATH: winPath(path) } }).catch(() => null)
  const code = Number(r?.code ?? r?.exitCode ?? 0)
  if (r === null || (code !== 0 && code !== 2)) return openPath($, path)
  return r
}

const RECYCLE = [
  '$p = $env:SP_TRASH_PATH',
  'if ($p.StartsWith([string][char]92 + [char]92)) { exit 3 }',
  '$d = New-Object System.IO.DriveInfo ([System.IO.Path]::GetPathRoot($p))',
  "if ($d.DriveType -ne 'Fixed') { exit 3 }",
  'Add-Type -AssemblyName Microsoft.VisualBasic',
  "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin')",
].join('; ')
export async function trashPath($: any, path: string): Promise<boolean | 'no-bin'> {
  const os = await openOs($)
  const r: any = os === 'windows'
    ? await $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', RECYCLE], { timeoutMs: 10_000, env: { SP_TRASH_PATH: winPath(path) } }).catch(() => null)
    : os === 'mac'
      ? await $.process.run(['osascript', '-e', 'on run argv', '-e', 'tell application "Finder" to delete (POSIX file (item 1 of argv))', '-e', 'end run', path], { timeoutMs: 10_000 }).catch(() => null)
      : await $.process.run(['gio', 'trash', path], { timeoutMs: 10_000 }).catch(() => null)
  if (r === null) return false
  if (Number(r?.exitCode ?? r?.code) === 3) return 'no-bin'
  return !(await $.fs.exists(path).catch(() => true))
}

export const REPO_URL = 'https://github.com/YounndAI/savepoint'
export async function openAppLink($: any, url: string) {
  const os = await openOs($)
  const cmd = os === 'windows' ? ['rundll32', 'url.dll,FileProtocolHandler', url] : [os === 'mac' ? 'open' : 'xdg-open', url]
  const r: any = await $.process.run(cmd, { timeoutMs: 8_000 }).catch(() => null)
  return r !== null && Number(r?.exitCode ?? r?.code) === 0
}

export async function openUrl($: any, url: string) {
  const os = await openOs($)
  const cmd = os === 'windows' ? ['explorer', url] : [os === 'mac' ? 'open' : 'xdg-open', url]
  const r: any = await $.process.run(cmd, { timeoutMs: 5_000 }).catch(() => null)
  if (r === null) {
    await $.ui.copy({ text: url }).catch(() => undefined)
    $.ui.toast(t('msg.open.browserFailed', { url }))
  }
  return r
}

export function isSavePath(path: string) {
  const isUrl = /^[a-z][a-z0-9+.-]+:/i.test(path)
  const isShare = /^(\\|\/\/)/.test(path)
  const isUp = /(^|[\\/])\.\.([\\/]|$)/.test(path)
  return !isUrl && !isShare && !isUp && /\.md$/i.test(path)
}

export function isLocalFolder(path: string) {
  return path !== '' && !path.includes('"') && !/^[a-z][a-z0-9+.-]+:/i.test(path) && !/^(\\|\/\/)/.test(path) && !/(^|[\\/])\.\.([\\/]|$)/.test(path)
}

export async function openPath($: any, path: string) {
  const os = await openOs($)
  const cmd = os === 'windows' ? ['explorer', winPath(path)] : [os === 'mac' ? 'open' : 'xdg-open', path]
  const r: any = await $.process.run(cmd, { timeoutMs: 5_000 }).catch(() => null)
  if (r === null) {
    await $.ui.copy({ text: path }).catch(() => undefined)
    $.ui.toast(t('msg.open.pathFailed', { name: baseName(path) }))
  }
  return r
}
