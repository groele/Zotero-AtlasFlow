"""Run the packaged add-on in private Zotero profiles, NEVER a user library."""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import threading
import time
import zipfile
from contextlib import ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import mkdtemp
from release_package import WORKBENCH_ID, WORKBENCH_URL, workbench_entry

ROOT = Path(__file__).resolve().parents[1]
HELPER = "migration-test@groele.org"


def inspect(file):
    with zipfile.ZipFile(file) as z:
        manifest = json.loads(z.read("manifest.json"))
    assert manifest["applications"]["zotero"]["id"] == WORKBENCH_ID
    return manifest


def next_build(package, path, version):
    """Create a test fixture only. Keep the actual plugin distributions byte-intact."""
    source_version = inspect(package)["version"].encode()
    with zipfile.ZipFile(package) as src, zipfile.ZipFile(path, 'w') as out:
        for entry in src.infolist():
            contents = src.read(entry)
            if entry.filename == 'manifest.json':
                manifest = json.loads(contents)
                manifest["version"] = version
                contents = json.dumps(manifest).encode()
            elif entry.filename in ('chrome/content/preferences.xhtml', 'chrome/content/index.html'):
                contents = contents.replace(source_version, version.encode())
            out.writestr(entry, contents)


def run(args):
    package = args.package.resolve()
    manifest = inspect(package)
    current = manifest["version"]
    following = current.rsplit(".", 1)[0] + "." + str(int(current.split(".")[-1]) + 1)
    assert manifest["applications"]["zotero"]["update_url"] == WORKBENCH_URL
    base = args.baseline.resolve() if args.baseline else None
    previous = inspect(base)["version"] if base else None
    (ROOT / 'tests').mkdir(exist_ok=True)
    root = Path(mkdtemp(prefix='native-test-migration-', dir=ROOT / 'tests'))
    scratch = root / 'scratch'
    scratch.mkdir()
    environment = dict(os.environ, TMP=str(scratch), TEMP=str(scratch), TMPDIR=str(scratch))
    print(root, flush=True)
    profile, data = root / "profile", root / "data"
    helper = profile / 'extensions' / HELPER
    helper.mkdir(parents=True)
    data.mkdir()
    def write(file, obj):
        file.write_text(json.dumps(obj, indent=2), encoding='utf-8')
    helper_app = {"id": HELPER, "strict_min_version": "10.0", "strict_max_version": "12.*",
                  "update_url":"https://localhost.invalid/isolated-test.json"}
    write(helper / 'manifest.json', {"manifest_version":2,"name":"Isolated migration checks","version":"1.0.0",
        "author":"AtlasFlow test suite", "description":"Isolated local checks",
        "applications":{"zotero":helper_app}, "browser_specific_settings":{"zotero":helper_app}})
    shutil.copyfile(ROOT / 'scripts/native-migration.js', helper / 'bootstrap.js')
    prefs = {
        "extensions.mindflow.backup.directory":str(root / "archives"),
        "extensions.zotero.useDataDir":True, "extensions.zotero.dataDir":str(data),
        "extensions.zotero.firstRun2":False, "extensions.zotero.firstRunGuidance":False,
        "extensions.zotero.warnOnUnsafeDataDir":False, "extensions.zotero.httpServer.enabled":False,
        "extensions.zotero.automaticScraperUpdates":False, "extensions.zotero.showPostUpgradeBanner":False,
        "extensions.autoDisableScopes":0, "extensions.enabledScopes":1,
        "extensions.zoteroWinWordIntegration.skipInstallation":True,
        "extensions.zoteroOpenOfficeIntegration.skipInstallation":True,
        "app.update.auto":False, "extensions.update.enabled":False, "extensions.logging.enabled":True,
        "extensions.update.autoUpdateDefault":True, "intl.locale.requested":"zh-CN",
    }
    (profile / 'user.js').write_text(''.join(f'user_pref({json.dumps(k)}, {json.dumps(v)});\n' for k,v in prefs.items()),encoding='utf-8')
    fixture = root / 'next-build.xpi'
    next_build(package, fixture, following)
    traffic = []
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            traffic.append(self.path)
            if self.path == '/workbench/update.json':
                body = (root / 'channel.json').read_bytes()
                mime = 'application/json'
            elif self.path == '/fixture.xpi':
                body = fixture.read_bytes()
                mime = 'application/x-xpinstall'
            else:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type', mime)
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
    with ThreadingHTTPServer(('127.0.0.1',0), Handler) as server, ExitStack() as cleanup:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        cleanup.callback(server.shutdown)
        url = f'http://127.0.0.1:{server.server_port}'
        entry = workbench_entry(inspect(fixture), url+'/fixture.xpi', hashlib.sha512(fixture.read_bytes()).hexdigest())
        config = dict(current=current, previous=previous, following=following, package=package.as_uri(),
                      old=base.as_uri() if base else None, feed=WORKBENCH_URL, endpoint=url+'/workbench/update.json',
                      identity=WORKBENCH_ID, data=str(data), nextEntry=entry)
        report = dict(previous=previous,version=current,simulation=following,phases=[],requests=traffic,
                      sha256=hashlib.sha256(package.read_bytes()).hexdigest(), passed=False)
        if base:
            report["baselineSha256"] = hashlib.sha256(base.read_bytes()).hexdigest()
        report["fixtureSha512"] = entry["update_hash"]
        report["testChannel"] = "loopback only, using the native Zotero background updater"
        phases = ['seed','manual','restart','updated'] if base else ['manual','restart','updated']
        for phase in phases:
            write(data/'test-config.json',dict(config,phase=phase))
            with (root/f'{phase}.log').open('wb') as log:
                proc = subprocess.Popen([str(args.zotero), '-wait-for-browser','-no-remote','-profile',str(profile),'-debug-text'],
                    stdout=log, stderr=subprocess.STDOUT, creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),
                    startupinfo=hidden_startup(), env=environment)
                try:
                    proc.wait(timeout=105)
                    if proc.returncode:
                        raise RuntimeError(f"Zotero process exited {proc.returncode}")
                except subprocess.TimeoutExpired:
                    proc.terminate()
                    proc.wait(timeout=15)
                    raise RuntimeError(f'Isolated process timeout: {phase}')
            result = json.loads((data/f'{phase}.json').read_text(encoding='utf-8'))
            report['phases'].append(result)
            write(root/'report.json',report)
            print(phase, result.get("pass"),len(result["checks"]),result.get('error',''),flush=True)
            if not result['pass']:
                raise RuntimeError(result.get('stack'))
            time.sleep(.5)
        assert '/fixture.xpi' in traffic and traffic.count('/workbench/update.json')>=2
        report["passed"]=True
        write(root/'report.json',report)


def hidden_startup():
    if os.name == "nt":
        info = subprocess.STARTUPINFO()
        info.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        info.wShowWindow = subprocess.SW_HIDE
        return info


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument("package",type=Path)
    parser.add_argument("--baseline",type=Path)
    parser.add_argument("--zotero",type=Path,default=Path(os.getenv("ZOTERO_PLUGIN_ZOTERO_BIN_PATH",r"C:\Program Files\Zotero\zotero.exe")))
    run(parser.parse_args())
