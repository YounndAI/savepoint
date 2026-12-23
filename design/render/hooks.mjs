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

import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const TESTS = new URL('../../tests/', import.meta.url).href
const PLUGIN = new URL('../../plugin/tests/', import.meta.url).href
const inPlugin = url => (url.startsWith(TESTS) ? PLUGIN + url.slice(TESTS.length) : url)

export async function resolve(spec, ctx, next) {
  if ((spec.startsWith('./') || spec.startsWith('../')) && !/\.[cm]?[jt]sx?$/.test(spec) && ctx.parentURL) {
    for (const base of [ctx.parentURL, inPlugin(ctx.parentURL)]) {
      for (const tail of ['.ts', '/index.ts']) {
        const u = new URL(spec + tail, base)
        if (existsSync(fileURLToPath(u))) return next(u.href, ctx)
      }
    }
  }
  return next(spec, ctx)
}
