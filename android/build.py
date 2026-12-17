"""Build and sign the offline Android edition with Android SDK Build Tools 35."""
import argparse
import hashlib
import itertools
import json
import os
from pathlib import Path
import shutil
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

ROOT = Path(__file__).resolve().parent.parent
MAIN = ROOT / 'android/app/src/main'
BUILD = ROOT / 'android/build'
WEB = ROOT / 'dist-android'
SDK = Path(os.environ['ANDROID_HOME'])
TOOLS = SDK / 'build-tools/35.0.0'
PLATFORM = SDK / 'platforms/android-35/android.jar'
KEYS = Path(os.environ['FORGE_KEY_DIR']).resolve()
OUTPUT = BUILD / 'DSA-Forge.apk'


def run(*args):
    subprocess.run(args, check=True)


def compile_app():
    if KEYS.is_relative_to(ROOT) or not (KEYS / 'forge.p12').is_file() or not (KEYS / 'password').is_file():
        raise SystemExit('Set FORGE_KEY_DIR to a private signing directory outside the repository.')
    if not (WEB / 'index.html').is_file() or (WEB / 'sw.js').exists():
        raise SystemExit('Build Android assets with npm run build -- --mode android before packaging.')
    shutil.rmtree(BUILD, ignore_errors=True)
    (BUILD / 'classes').mkdir(parents=True)
    run(TOOLS / 'aapt2', 'compile', '--dir', MAIN / 'res', '-o', BUILD / 'res.zip')
    run(TOOLS / 'aapt2', 'link', '--manifest', MAIN / 'AndroidManifest.xml', '-I', PLATFORM,
        '-o', BUILD / 'base.apk', BUILD / 'res.zip')
    run('javac', '--release', '8', '-encoding', 'UTF-8', '-g:none', '-classpath', PLATFORM,
        '-d', BUILD / 'classes', *sorted((MAIN / 'java').rglob('*.java')))
    run('java', '-cp', TOOLS / 'lib/d8.jar', 'com.android.tools.r8.D8', '--min-api', '26',
        '--release', '--lib', PLATFORM, '--output', BUILD, *sorted((BUILD / 'classes').rglob('*.class')))
    with ZipFile(BUILD / 'base.apk') as base:
        files = {path: base.read(path) for path in base.namelist()}
    files['classes.dex'] = (BUILD / 'classes.dex').read_bytes()
    for asset in sorted(WEB.rglob('*')):
        if asset.is_file() and asset.name != 'forge-512.png':
            if asset.suffix not in {'.html', '.js', '.css', '.woff2', '.png'}:
                raise ValueError('Unexpected asset: ' + asset.name)
            files['assets/www/' + asset.relative_to(WEB).as_posix()] = asset.read_bytes()
    files['assets/Inter-LICENSE.txt'] = (ROOT / 'node_modules/@fontsource-variable/inter/LICENSE').read_bytes()
    return files


def package(files, js_level, dex_level):
    unsigned, aligned, signed = (BUILD / name for name in ['input.zip', 'aligned.apk', 'candidate.apk'])
    with ZipFile(unsigned, 'w') as archive:
        for path, data in files.items():
            level = 9
            if path.endswith('.js'):
                level = js_level
            elif path.endswith('.dex'):
                level = dex_level
            elif path.endswith(('.arsc', '.woff2', '.png')):
                level = 0
            archive.writestr(ZipInfo(path), data, ZIP_DEFLATED if level else ZIP_STORED, level)
    run(TOOLS / 'zipalign', '-f', '4', unsigned, aligned)
    run(TOOLS / 'apksigner', 'sign', '--ks', KEYS / 'forge.p12', '--ks-key-alias', 'forge',
        '--ks-pass', 'file:' + str(KEYS / 'password'), '--v4-signing-enabled', 'false',
        '--out', signed, aligned)
    run(TOOLS / 'apksigner', 'verify', signed)
    run(TOOLS / 'zipalign', '-c', '4', signed)
    with ZipFile(signed) as output:
        if any(output.read(path) != data for path, data in files.items()):
            raise ValueError('Asset mismatch in signed package')
    return signed


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--optimize', action='store_true', help='Compare 50 signed compression profiles')
    options = parser.parse_args()
    files = compile_app()
    profiles = itertools.product(range(10), [0, 1, 3, 6, 9]) if options.optimize else [(7, 6)]
    results = []
    winner = None
    for index, (js, dex) in enumerate(profiles, 1):
        apk = package(files, js, dex)
        item = dict(iteration=index, js=js, dex=dex, bytes=apk.stat().st_size,
                    sha256=hashlib.sha256(apk.read_bytes()).hexdigest())
        results.append(item)
        if winner is None or item['bytes'] < winner['bytes']:
            winner = item
            shutil.copyfile(apk, OUTPUT)
        print(f"{index:02}  JS {js}  DEX {dex}  {item['bytes']} bytes  verified", flush=True)
    report = dict(selected=winner, profiles=results)
    (BUILD / 'profiles.json').write_text(json.dumps(report, indent=2) + '\n')
    print(OUTPUT, winner)
    run(TOOLS / 'apksigner', 'verify', '--verbose', '--print-certs', OUTPUT)


if __name__ == '__main__':
    main()
