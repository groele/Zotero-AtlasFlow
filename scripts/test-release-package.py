"""Exercise release failures using an isolated synthetic plugin."""
import json
import os
from pathlib import Path
import tempfile
import unittest
import zipfile
from release_package import WORKBENCH_FEED, WORKBENCH_FEEDS, WORKBENCH_ID, WORKBENCH_URL, build, verify, metadata

class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.repo = "Zotero-Sample"
        self.identities = ("sample@example.org", "legacy@example.org")
        self.feeds = ("update.json", "zotero/update.json")
        self.manifest = {"version": "1.2.3", "applications": {"zotero": {
            "id": self.identities[0], "strict_min_version": "10", "strict_max_version": "10.*"}}}
        self.write_json("manifest.json", self.manifest)
        for name in ("bootstrap.js", "prefs.js", "chrome.manifest", "chrome/content/preferences.xhtml"):
            target = self.root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(">v1.2.3<", encoding="utf-8")
        entry = {"version": "1.2.3", "update_hash": "sha256:old",
                 "update_link": "https://github.com/groele/Zotero-Sample/releases/download/v1.2.3/zotero-sample-1.2.3.xpi",
                 "applications": {"zotero": {"strict_min_version": "10", "strict_max_version": "10.*"}}}
        for feed in self.feeds:
            self.write_json(feed, {"addons": {i: {"updates": [entry]} for i in self.identities}})
        self.output = self.root / "candidate.xpi"

    def write_json(self, name, value):
        file = self.root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps(value), encoding="utf-8")

    def check(self, update=False):
        return verify(self.root, self.output, self.repo, self.feeds, self.identities, update)

    def prepare_workbench(self, status="released"):
        self.repo = "Zotero-AtlasFlow"
        self.feeds = WORKBENCH_FEEDS
        self.identities = (WORKBENCH_ID,)
        app = {"id": WORKBENCH_ID, "update_url": WORKBENCH_URL,
               "strict_min_version": "10.0", "strict_max_version": "12.*"}
        self.manifest = {"version": "1.2.3", "applications": {"zotero": app},
                         "browser_specific_settings": {"zotero": dict(app)}}
        for target in ("manifest.json", "zotero/manifest.json"):
            self.write_json(target, self.manifest)
        self.write_json("docs/brand/product.json", {"version": "1.2.3", "releaseStatus": status})
        for target in self.feeds:
            self.write_json(target, {"addons": {WORKBENCH_ID: {"updates": []}}})
        build(self.root, self.output)

    def test_workbench_initial_release_and_immutable_rebuild(self):
        self.prepare_workbench()
        report = self.check(update=True)
        self.assertEqual(report, self.check())
        self.assertEqual(report, self.check(update=True))
        feed = self.root / WORKBENCH_FEED
        before = feed.read_bytes()
        entry, = json.loads(before)["addons"][WORKBENCH_ID]["updates"]
        self.assertEqual(entry["update_hash"], "sha512:" + report["sha512"])
        self.assertTrue(entry["update_link"].endswith("/v1.2.3/zotero-atlasflow-1.2.3.xpi"))
        (self.root / "bootstrap.js").write_text("changed")
        build(self.root, self.output)
        with self.assertRaisesRegex(ValueError, "SHA-512 mismatch"):
            self.check()
        with self.assertRaisesRegex(ValueError, "Cannot replace"):
            self.check(update=True)
        self.assertEqual(feed.read_bytes(), before)
        self.assertEqual((self.root / "update.json").read_bytes(), before)

    def test_workbench_rejects_legacy_channel_and_feed_regression(self):
        self.prepare_workbench()
        with self.assertRaisesRegex(ValueError, "both AtlasFlow update feeds"):
            verify(self.root, self.output, self.repo, ("update.json",), self.identities, update=True)
        self.write_json(WORKBENCH_FEED, {"addons": {WORKBENCH_ID: {"updates": [{"version": "1.2.10"}]}}})
        with self.assertRaisesRegex(ValueError, "Cannot regress"):
            self.check(update=True)
        self.manifest["browser_specific_settings"]["zotero"]["update_url"] = WORKBENCH_URL.replace("AtlasFlow", "MindFlow")
        self.write_json("zotero/manifest.json", self.manifest)
        with self.assertRaisesRegex(ValueError, "invalid workbench update channel"):
            self.check(update=True)

    def test_unpublished_workbench_does_not_advertise_itself(self):
        self.prepare_workbench("unreleased")
        self.assertTrue(verify(self.root, self.output, self.repo, self.feeds,
                               self.identities, candidate=True)["candidate"])
        with self.assertRaisesRegex(ValueError, "Unreleased builds"):
            self.check(update=True)
        data = json.loads((self.root / WORKBENCH_FEED).read_bytes())
        self.assertEqual(data["addons"][WORKBENCH_ID]["updates"], [])

    def test_stale_hash_is_rejected_then_all_aliases_are_synchronized(self):
        build(self.root, self.output)
        with self.assertRaisesRegex(ValueError, "SHA-256 mismatch"):
            self.check()
        report = self.check(update=True)
        self.assertEqual(self.check(), report)
        for feed in self.feeds:
            data = json.loads((self.root / feed).read_text())
            for identity in self.identities:
                self.assertEqual(data["addons"][identity]["updates"][0]["update_hash"],
                                 "sha256:" + report["sha256"])

    def test_candidate_checks_payload_without_mutating_published_feeds(self):
        self.write_json('docs/brand/product.json', {'version': '1.2.3', 'releaseStatus': 'unreleased'})
        build(self.root, self.output)
        before = [(self.root / feed).read_bytes() for feed in self.feeds]
        report = verify(self.root, self.output, self.repo, self.feeds, self.identities, candidate=True)
        self.assertTrue(report['payloadVerifiedAgainstWorkspace'])
        self.assertEqual(report['updateFeedsVerified'], [])
        self.assertEqual(before, [(self.root / feed).read_bytes() for feed in self.feeds])
        with self.assertRaisesRegex(ValueError, 'cannot update'):
            verify(self.root, self.output, self.repo, self.feeds, self.identities, update=True, candidate=True)
        self.write_json('docs/brand/product.json', {'version': '1.2.3', 'releaseStatus': 'released'})
        with self.assertRaisesRegex(ValueError, 'unreleased'):
            verify(self.root, self.output, self.repo, self.feeds, self.identities, candidate=True)

    def test_localized_badge_checks_real_version_argument(self):
        target = self.root / 'chrome/content/preferences.xhtml'
        target.write_text('''<span data-l10n-id="mindflow-pref-version" data-l10n-args='{"version":"1.2.3"}'/>''')
        metadata(self.root)
        target.write_text(target.read_text().replace('1.2.3', '1.2.2'))
        with self.assertRaisesRegex(ValueError, 'badge mismatch'):
            metadata(self.root)

    def test_rebuild_is_byte_identical_after_mtime_changes(self):
        build(self.root, self.output)
        before = self.output.read_bytes()
        os.utime(self.root / "bootstrap.js", (1700000000, 1700000000))
        build(self.root, self.output)
        self.assertEqual(self.output.read_bytes(), before)

    def test_modified_runtime_payload_is_rejected(self):
        build(self.root, self.output)
        self.check(update=True)
        (self.root / "bootstrap.js").write_text("changed")
        with self.assertRaisesRegex(ValueError, "Stale XPI resource"):
            self.check()

    def test_crlf_and_lf_checkouts_produce_the_same_installer(self):
        script = self.root / 'bootstrap.js'
        script.write_bytes(b'// unicode-safe runtime\r\nconst value = 1;\r\n')
        build(self.root, self.output)
        before = self.output.read_bytes()
        script.write_bytes(script.read_bytes().replace(b'\r\n', b'\n'))
        build(self.root, self.output)
        self.assertEqual(self.output.read_bytes(), before)

    def test_missing_or_duplicate_runtime_resources_are_rejected(self):
        build(self.root, self.output)
        with zipfile.ZipFile(self.output, "a") as archive:
            archive.writestr("unexpected.txt", "injected")
        with self.assertRaisesRegex(ValueError, "file set mismatch"):
            self.check()

    def test_mirror_version_and_settings_mismatch_are_rejected(self):
        self.write_json("zotero/manifest.json", {**self.manifest, "version": "1.2.2"})
        with self.assertRaisesRegex(ValueError, "version mismatch"):
            metadata(self.root)
        self.write_json("zotero/manifest.json", self.manifest)
        (self.root / "chrome/content/preferences.xhtml").write_text(">v1.2.2<")
        with self.assertRaisesRegex(ValueError, "badge mismatch"):
            metadata(self.root)

    def test_runtime_cache_version_must_match_the_package(self):
        index = self.root / 'chrome/content/index.html'
        index.write_text('<link href="./assets/mindflow.css?v=1.2.3"><script src="./assets/app.iife.js?v=1.2.3"></script>')
        metadata(self.root)
        index.write_text(index.read_text().replace('mindflow.css?v=1.2.3', 'mindflow.css?v=1.2.2'))
        with self.assertRaisesRegex(ValueError, 'cache version mismatch'):
            metadata(self.root)

    def test_invalid_later_feed_never_partially_updates_earlier_feed(self):
        build(self.root, self.output)
        before = (self.root / self.feeds[0]).read_bytes()
        bad = json.loads((self.root / self.feeds[1]).read_text())
        del bad["addons"][self.identities[1]]
        self.write_json(self.feeds[1], bad)
        with self.assertRaisesRegex(ValueError, "identities mismatch"):
            self.check(update=True)
        self.assertEqual((self.root / self.feeds[0]).read_bytes(), before)

if __name__ == "__main__":
    unittest.main()
