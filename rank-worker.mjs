import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync } from 'node:fs'

// Keep the local model warm for the lifetime of this server. Neither user
// data nor API credentials are supplied to the worker at startup.
export function speechWorker() {
  const python = '.local/v2/env/bin/python'
  let child
  let startup
  let pending
  let stopped = false

  function start() {
    if (stopped || !existsSync(python) || !existsSync('.local/speech-model/params.npz'))
      return Promise.resolve(false)
    if (startup) return startup
    const processHandle = spawn(python, ['-u', 'scope_rank.py', '--serve'], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: {
        HOME: process.env.HOME,
        PATH: '/opt/homebrew/bin:/usr/bin:/bin',
        PYTHONUTF8: '1',
        PYTHONNOUSERSITE: '1',
        OPENBLAS_NUM_THREADS: '1',
        OMP_NUM_THREADS: '1',
      },
    })
    child = processHandle
    startup = new Promise((ready) => {
      const timer = setTimeout(stopWorker, 15000)
      function stopWorker() {
        clearTimeout(timer)
        ready(false)
        if (child !== processHandle) return
        child = startup = undefined
        pending?.(null)
        processHandle.kill()
      }
      processHandle.once('error', stopWorker)
      processHandle.stdin.on('error', stopWorker)
      processHandle.once('exit', stopWorker)
      const messages = createInterface({ input: processHandle.stdout })
      messages.on('line', (line) => {
        if (child !== processHandle) return
        try {
          const data = JSON.parse(line)
          if (data.ready === 'v7_size') {
            clearTimeout(timer)
            ready(true)
          } else pending?.(data)
        } catch {
          stopWorker()
        }
      })
    })
    return startup
  }

  return {
    start,
    async score(body, signal) {
      if (!(await start()) || !child || pending) throw Error('unavailable')
      signal.throwIfAborted()
      return new Promise((resolve, reject) => {
        const current = child
        const cancel = () => {
          if (child === current) {
            child = startup = undefined
            current.kill()
          }
          finish(null)
        }
        const timer = setTimeout(cancel, 20000)
        function finish(data) {
          clearTimeout(timer)
          signal.removeEventListener('abort', cancel)
          pending = undefined
          if (data) resolve(data)
          else reject(Error('unavailable'))
        }
        pending = finish
        signal.addEventListener('abort', cancel, { once: true })
        current.stdin.write(JSON.stringify(body) + '\n')
      })
    },
    close() {
      stopped = true
      child?.kill()
    },
  }
}
