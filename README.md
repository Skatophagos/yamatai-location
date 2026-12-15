# 邪馬臺國道里推演 · Yamatai itinerary

![Map of Korea and Japan with the route from Daifang commandery and the computed positions of Tōma and Yamatai](yamatai-location-card.png)

An interactive map for testing the readings of the route to Yamatai in the *Wèizhì* account of the Wa (《三國志・魏書・東夷傳・倭人》). The distances, days and bearings of the text are treated as parameters and computed, clause by clause, over a map of sea and land with nothing modern on it. Each school's reading is a preset: you can see where it puts Tōma (投馬國), Yamatai (邪馬臺國) and Kuna (狗奴國), and what it has to assume to get there.

The page is in Japanese (default), English and Traditional Chinese.

日本語・中文の説明はこのファイルの末尾にあります。／日文、中文說明見本檔末尾。

## What is in it

- **Eight readings as presets**: the literal text; Naitō Konan's south → east; a Kinai reading with 一月 → 一日; the Kyūshū emendation to one day; Enoki Kazuo's radial reading from Ito; an empirical bearing correction fitted to the agreed legs; the residual of the 12,000 *li*; Furuta Takehiko's sum.
- **Every assumption is a control**: length of the *li*, speed by water and by land, bearing tolerance, how far from shore a ship may go, which seas are open, where Daifang and Fumi are placed.
- **Calibration** from the legs nobody disputes (Kuya → Tsushima → Iki → Matsura → Ito), giving the length of the *li* and the systematic bearing error.
- **27 proposed sites** for Yamatai, Tōma and Kuna, with an inverse calculation: what the text would have to mean for a given site to be right.
- **The twenty-one outlying countries** (旁國) as identified by seven scholars, plotted in the order of the text.
- **Reconstructed ancient shorelines** (dashed, display only) for eight places where the coast has moved.
- **The source text** with a plain translation (Japanese and English) and notes in all three languages.

## Using it

- **One file, no server**: open `yamatai.html` in a browser. Everything is inside it. This is the file to upload to Neocities or to send to someone.
- **As a site**: the repository root is the site (`index.html` plus five scripts and `geo.json`). Opening `index.html` by double-click will not work, because browsers do not let a local page load `geo.json`; serve the folder instead, for example `python3 -m http.server` and then `http://localhost:8000/`.

A reading and a language can be linked directly: `#naito` (Japanese), `#en-naito`, `#zh-naito`. The preset names are `literal`, `naito`, `kinai1`, `oneday`, `enoki`, `empirical`, `residual`, `furuta`.

The page asks Google Fonts for its typefaces; if that request fails it falls back to the fonts on the reader's machine and works the same.

### Putting it on GitHub Pages

1. Create a new repository on GitHub and upload everything in this folder (the *Add file → Upload files* button accepts a drag-and-drop of the whole folder's contents).
2. In the repository, open *Settings → Pages*, choose *Deploy from a branch*, pick the `main` branch and the `/ (root)` folder, and save.
3. After a minute the page is at `https://<your-user>.github.io/<repository>/`, and the single-file version at `…/yamatai.html`.

### Putting it on Neocities

Upload `yamatai.html` alone. It will be served at `https://<your-site>.neocities.org/yamatai`.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Markup and styles |
| `i18n.js` | Interface strings in three languages, and the list of sources |
| `data.js` | Places on the route, proposed sites, presets, calibration legs, ancient shorelines, outlying countries |
| `text.js` | The source text, translations and notes |
| `engine.js` | The routing and zone calculations (no text; also runs under Node) |
| `app.js` | Map drawing, controls, tables |
| `geo.json` | Land/sea grid and coast outlines, built from Natural Earth |
| `yamatai.html` | All of the above in one file (generated) |
| `tools/` | Scripts that rebuild `geo.json` and `yamatai.html`, and the tests |

## How the calculation works

The map is a grid of 0.025° cells (about 2.5 km), land or sea. Travel by water is the shortest path over sea cells that stay within a set distance of the coast; travel by land is the shortest path over land cells, lengthened by a detour factor. A clause of the form "bearing + distance" becomes the set of cells whose travelled distance from the starting point falls within a tolerance of the stated distance and whose bearing falls within a tolerance of the stated bearing. The best cell in that set is the computed position, and the next clause starts from it. The method section of the page gives the details and the numbers used.

## Changing the content

All content is plain data in `data.js`, `text.js` and `i18n.js`. Strings are written once per language, as `L('日本語', 'English', '中文')` or `[ja, en, zh]`.

- **A new proposed site**: add a line to `CANDIDATES` in `data.js` (`k` is `'Y'`, `'T'` or `'K'`; give latitude, longitude, school, name, location and who proposed it).
- **A new reading**: add an entry to `SCHEMAS`.
- **Another scholar's outlying countries**: add a scheme to `BOKOKU.schemes` and its key to `BOKOKU.order`.
- **A shoreline**: add a feature to `PALEO` (lists of `[longitude, latitude]` points).

After any change run `python3 tools/build_standalone.py` to regenerate `yamatai.html`, and `node tools/test_engine.js` to check that nothing is missing in any language.

## Rebuilding

```sh
node tools/test_engine.js           # checks; needs only Node.js
python3 tools/build_standalone.py   # regenerates yamatai.html; needs only Python 3
sh tools/build_map.sh               # regenerates geo.json; needs npm, and Python with numpy and Pillow
```

`build_map.sh` downloads Natural Earth's 1:10m land through the `world-atlas` package, clips it, rasterises it (`tools/raster.py`, which also opens the straits narrower than one cell, such as Kanmon, Naruto and Akashi) and writes `geo.json` (`tools/build_geo.py`).

## Limits to keep in mind

- The coast used for routing is the modern one. The ancient shorelines are drawn by hand from published descriptions and are schematic; they do not enter the calculation.
- Land travel ignores relief: no elevation model is used, only a detour factor.
- The translations and notes are working drafts and have not been checked by a specialist. Some notes on textual variants were written from memory.
- The works of Naitō, Shiratori, Enoki and others are reported from the citations and summaries in Wāng Xiàngróng 1982; the originals were not consulted. The page marks these as such in its list of sources.
- The outlying countries are placed at district or township level from the table in Wāng 1982 (pp. 82–84); positions are approximate.
- Scholarship after 1982 is thinly covered.

## Sources and credits

- Map: [Natural Earth](https://www.naturalearthdata.com/) 1:10m land (public domain), via the `world-atlas` package.
- Survey of the scholarship: 汪向榮《邪馬台國》, 中國社會科學出版社, 1982.
- The full list, with links and a note on what each source was used for, is the last section of the page.
- The code, translations and notes were drafted with Claude (Anthropic).

## Licence

No licence has been chosen yet. Until one is added, the default is that others may read the code but not reuse it. The map data from Natural Earth is in the public domain.

---

## 日本語

『魏志』倭人伝の行程記事（里数・日数・方位）をパラメータとして扱い、現代の情報を消した海陸図の上で一句ずつ計算する対話型の地図です。文字どおりの読み、内藤湖南の「南→東」、「一月→一日」、榎一雄の放射読み、古田武彦の総和など八つの読みをプリセットとして切り替え、それぞれが投馬国・邪馬台国・狗奴国をどこに置くことになるか、そのために何を仮定しなければならないかを確かめられます。二十一旁国の比定（七家）、古海岸線の復元（破線）、原文の現代語訳と注も収めています。

- `yamatai.html` 一つで動きます（ブラウザで開くだけ。Neocities にはこの一枚を上げれば足ります）。
- リポジトリの直下がそのままサイトになっているので、GitHub Pages では `main` ブランチの `/ (root)` を公開先に選んでください。
- 経路計算に使う海岸線は現代のもので、古海岸線は表示のみです。訳と注は草稿であり、内藤・白鳥・榎らの説は汪向栄 1982 の引用と要約によっています。

## 中文

把〈魏志倭人傳〉的里數、日數、方位當作參數，在去盡現代信息的海陸圖上逐句推算的互動地圖。照字面讀、內藤湖南的「南→東」、「一月→一日」、榎一雄的放射讀法、古田武彥的總和等八種讀法各設為預設，可以看到各家讀法會把投馬國、邪馬臺國、狗奴國放到哪裡，又各自需要什麼假設。另收二十一旁國的比定（七家）、古海岸線復原（虛線）以及原文的注釋。

- 單獨一個 `yamatai.html` 即可使用（用瀏覽器打開即可；放 Neocities 只需上傳這一個檔）。
- 倉庫根目錄就是網站本身，GitHub Pages 選 `main` 分支的 `/ (root)` 即可。
- 路徑計算用的是現代海岸線，古海岸線僅供顯示；譯文與注釋是草稿，內藤、白鳥、榎等人的說法皆據汪向榮 1982 的引述與概括。
