import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'

export default function extract() {
  const files = 'android/build/unpacked'
  rmSync(files, { recursive: true, force: true })
  execFileSync('python3', ['-m', 'zipfile', '-e', 'android/build/DSA-Forge.apk', files])
}
