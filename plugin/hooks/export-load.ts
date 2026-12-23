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

import { exporting } from './export'
import { noteCompact } from './diag'
import { shareSave } from './ledger'
import { ledgerRowsFor } from './vault'

export async function loadExport($: any, savePath: string | null, latestPath: string | null = savePath) {
  exporting.savePath = savePath
  exporting.latestPath = latestPath
  exporting.flash = null
  const text = savePath ? await $.fs.read(savePath).then((x: any) => String(x ?? '')).catch(() => null) : null
  exporting.text = text
  if (savePath && text) {
    const rows = await ledgerRowsFor($, savePath, text).catch(() => null)
    const copy = shareSave(text, rows ?? [])
    exporting.text = copy.text
    if (copy.cut.length > 0) noteCompact('share', `${copy.cut.length} item(s) stay shortened in the copy: ${rows === null ? 'the ledger could not be read' : 'the ledger has no row for them'}`)
  }
  const home = String((await $.env.get('USERPROFILE').catch(() => undefined)) || (await $.env.get('HOME').catch(() => undefined)) || '')
  const user = home.split(/[\\/]/).filter(Boolean).pop() ?? ''
  const uname = String((await $.env.get('USERNAME').catch(() => undefined)) || (await $.env.get('USER').catch(() => undefined)) || '')
  exporting.names = [...new Set([user, uname].filter(n => n.length >= 3))]
}
