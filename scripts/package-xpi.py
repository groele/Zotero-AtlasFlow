from pathlib import Path
from release_package import WORKBENCH_FEEDS, main

main(Path(__file__).resolve().parents[1], 'Zotero-AtlasFlow',
     WORKBENCH_FEEDS, ('mindflow@groele.org',),
     'docs/package-verification.json')
