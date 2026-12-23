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

import { expect, test } from 'claude-code/testing'
import { recordEdit } from '../hooks/edits'
import { getRepos, S } from '../hooks/shared'
import { gatherFacts } from '../hooks/vault'

const ROOT = 'C:/work/demo'
const quiet: any = new Proxy({}, { get: () => async () => undefined })

function host(answers: Record<string, string>) {
  const state = new Map<string, unknown>()
  const runs: { argv: string[]; init: any }[] = []
  const $: any = new Proxy(
    {
      state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) },
      fs: { stat: async (p: string) => ({ kind: 'file', realPath: p, mtimeMs: 0, size: 1 }) },
      session: { root: async () => ROOT, messages: async () => [] },
      process: {
        run: async (argv: string[], init: any) => {
          runs.push({ argv, init })
          const [, flag, dir, ...rest] = argv
          const out = flag === '-C' ? answers[`git ${rest.join(' ')}`] : undefined
          if (dir!.includes('gone')) throw new Error('no such folder')
          return { exitCode: out === undefined ? 128 : 0, stdout: out ?? '', stderr: '' }
        },
      },
    } as any,
    { get: (o, k) => (k in o ? o[k as string] : quiet) },
  )
  return { $, runs }
}

test('Facts name the session folder to git and never run it from inside that folder; the first file keeps its first letter', async () => {
  const was = S.sessionRoot
  try {
    S.sessionRoot = `${ROOT}/`
    const h = host({
      'git rev-parse --abbrev-ref HEAD': 'main\n',
      'git rev-parse --short HEAD': 'abc1234\n',
      'git rev-list --count @{u}..HEAD': '2\n',
      'git status --porcelain': ' M a.ts\n?? b.md\n',
    })
    expect(await gatherFacts(h.$)).toMatchObject({ branch: 'main', commit: 'abc1234, 2 ahead', uncommitted: ['a.ts', 'b.md'] })
    expect(h.runs.map(r => [r.argv[2], r.init.cwd])).toEqual(Array.from({ length: 4 }, () => [ROOT, undefined]))
    S.sessionRoot = 'C:/gone'
    const gone = await gatherFacts(host({}).$)
    expect(gone.branch).toBeUndefined()
    expect(gone.folder).toBeDefined()
  } finally {
    S.sessionRoot = was
  }
})

test('an edit finds its repository from the file folder and counts what is not committed', async () => {
  const h = host({ 'git rev-parse --show-toplevel': 'C:/work/repo-a\n', 'git status --porcelain': ' M a.ts\n?? b.md\n' })
  await recordEdit(h.$, 'C:/work/repo-a/src/a.ts', Date.now())
  expect(h.runs.map(r => [...r.argv, r.init.cwd])).toEqual([
    ['git', '-C', 'C:/work/repo-a/src', 'rev-parse', '--show-toplevel', undefined],
    ['git', '-C', 'C:/work/repo-a', 'status', '--porcelain', undefined],
  ])
  expect(await getRepos(h.$)).toMatchObject({ roots: ['C:/work/repo-a'], dirty: 2, unchecked: 0 })
})
