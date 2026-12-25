# HookDeck Catalogue System

Ye document batata hai ki HookDeck ka songs-ka-database (catalogue) **kaise banta hai, kaise verify hota hai, kya karna hai aur kya kabhi nahi karna hai.**
Sab kuch free hai, koi API key nahi, aur aapke laptop pe kuch nahi chalta (sab GitHub pe).

---

## 1. Maqsad

Ek aisa song-database jisme **har song ka artist, language aur year online sources se confirm ho**.
Jo song confirm nahi hota wo catalogue me **dikhta hi nahi** (pending list me rehta hai aur har hafte dobara try hota hai). Andaaza (guess) catalogue me kabhi nahi jata.

## 2. Pipeline (3 step, sab GitHub Actions pe: "Catalogue" workflow)

| Step | Kya hota hai | Code |
|---|---|---|
| 1. Harvest | YouTube search se candidate songs jama hote hain (12 languages x moods x artists). Junk hataya jaata hai (jukebox, shorts, >10 min, spam, kam-quality channel). Har video ka "embed me chalta hai ya nahi" check hota hai. | `tools/harvest.mjs` |
| 2. Verify (12 parallel jobs) | Har song ka **saboot** (evidence) jama hota hai: YouTube ka apna music-credit card, description ke "Singer:" lines, YouTube ke people cards, aur Apple iTunes (artist, genre, release date). | `tools/verify.mjs` |
| 3. Finalize | Likhe hue rules (neeche) lagte hain. Jo pass hua wo catalogue me, baaki pending me. Phir **auto-approval gates** chalte hain. Pass to draft publish, fail to purana catalogue safe rehta hai. | `tools/finalize.mjs` |

Schedule: **har Monday subah ~8 baje (India)** apne aap chalta hai. Haath se bhi chala sakte hain (GitHub > Actions > Catalogue > Run workflow).

## 3. Files kahan hain

Repo: `github.com/dnegi446/hookdeck`, branch **`catalogue-draft`**, folder `data/`

| File | Kya hai |
|---|---|
| `data/catalogue.json` | Final verified catalogue (app isse padhega) |
| `data/catalogue.csv` | Wahi, Excel/Google Sheets me kholne layak |
| `data/qa-report.json` | Gates ka result, counts, pending kitne aur kyun |
| `data/pending.json` | Jo songs verify nahi hue, har ek ka kaaran |
| `data/verify-cache.json` | Pichhle verification ka saboot (taaki har hafte sirf naye songs check ho) |

Catalogue **site pe tab tak nahi lagta jab tak aap haan na bolo.** Draft branch ka site pe koi asar nahi.

## 4. Verification rules (kya "confirmed" mana jaata hai)

### Artist
Ek naam tab "verified" hai jab uske paas **kam se kam 2 points** hon:

| Saboot | Points |
|---|---|
| M: YouTube ka music-credit card ("Song / Artist / Album" jo label ne diya) | 2 |
| S: description me uploader ne likha "Singer: ..." | 2 |
| T: naam video ke title me hai | 1 |
| C: naam channel ke naam me hai | 1 |
| D: naam description me hai | 1 |
| K: YouTube ke people card me hai aur wo singer/rapper/musician hai (actor nahi) | 1 |
| I: Apple iTunes ke matching song ka artist yahi hai | 1 |

- Aam shabd jaise naam (Divine, King, KD, Kaka, Shubh...) ke liye M, S ya C zaroori hai, sirf title kaafi nahi.
- Artist ke bina song catalogue me nahi aata.
- **Pehla (lead) artist** 2 points se aata hai. **Dusre/teesre naam** tabhi jo M, S ya K saboot ho (yaani sach me gaane wala). Sirf title/description/iTunes me dikhne wale naam (composer, lyricist, producer, remix DJ) hata diye jaate hain. (Audit me mila: Barkat me Kaptaan/Black Virus lyricist-composer the.)

### Language
Language sirf **search query se nahi** maani jaati. Har language ko points milte hain:
- title/channel me language ka naam, description me (sirf agar ek hi language ka zikr ho): +1 har
- title ki script (Gurmukhi = Punjabi, Telugu, Tamil, Bengali, Gujarati script): +1; Devanagari: +0.5 (Hindi/Marathi/Bhojpuri/Haryanvi ko)
- iTunes genre: Bollywood = Hindi, Punjabi Pop = Punjabi, Tamil/Telugu/Bengali/Marathi...: +1; Pop/Rock/Hip-Hop jaise = English +0.5
- artist ka apna language profile: sirf ek language wala artist +1, kai language wala +0.5 har
- search query ki language: sirf +0.5 (akeli kabhi kaafi nahi)

Language verified = **2 ya zyada points** aur doosri language se saaf aage. Warna song pending (`lang-unverified` / `lang-ambiguous`).
Agar kisi single-language artist ka song uski language se mel nahi khata to bhi pending (`artist-language-conflict`).

### Year
- Sirf **iTunes ki original release date** ya description me likhi "Released on" tarikh se.
- Agar do sources 1 saal se zyada alag batayein, ya release date upload date ke baad ho, to year **khaali** (`null`) chhodi jaati hai. Year kabhi guess nahi hota.
- Upload year ko release year nahi maana jaata.
- "Retro" tag sirf tab, jab verified year 2004 ya usse pehle ka ho.

### Mood tags (romantic, party, sad...) — saaf baat
Mood tags **inferred** hain (search query + title ke shabdon se), verified nahi. Ye "alag-alag suno" ke liye theek hain, par 100% proven nahi. `newhits` = pichhle ~8 mahine me upload aur 10 lakh+ views.

## 5. Auto-approval gates (khud approve karne wale checks)

Catalogue tabhi "approved" hota hai jab sab pass ho:
1. Har song ka kam se kam 1 verified artist
2. Har song ki verified language (score 2+)
3. Koi duplicate video id nahi (aur same song ke do upload hon to ek hi rakhta hai: official/zyada views wala)
4. Har song 110 se 600 second ka
5. Har language me kam se kam 100 songs
6. Kul 5000+ songs
7. Pichhle approved catalogue se 35% se zyada kam nahi

**Koi gate fail hua** to naya catalogue publish nahi hota, **purana approved catalogue jaisa tha waisa rehta hai**, aur `qa-report.json` me likha hota hai ki kaunsa gate fail hua.

## 6. Khud-sudhaar (self-correction)

- Galat language/artist wale song khud pending me chale jaate hain (catalogue me nahi rehte).
- Pending songs **har hafte dobara** check hote hain (naya data aane par pass ho sakte hain).
- Jo video hat gaya ya embed band hua, wo harvest ke "embed check" me nikal jaata hai.
- Kisi gate ke fail hone par pichhla approved catalogue bachta hai.

## 7. DOs

- Naya artist/language chahiye? `js/artists.js` (ya `tools/seeds.mjs` ka EXTRA) me naam jodo, agle weekly run me aa jayega.
- Rules badalne ho to `tools/finalize.mjs` me badlo. Saboot cache me hai, dobara YouTube nahi chhedna padta.
- Naya catalogue app me lagane se pehle `qa-report.json` dekho: `approved: true` hona chahiye.
- Site pe lagane se pehle hamesha dikhao aur haan lo.

## 8. DON'Ts

- Search query ki language ko akeli language-proof mat maano.
- Upload year ko release year mat likho.
- Kisi artist ko sirf title me naam dikhne se mat jodo (2 saboot chahiye).
- Pending songs ko haath se catalogue me mat daalo.
- Catalogue ko bina "approved" hue app me mat lagao.
- Koi paid API/key mat jodo (free rehna hai).
- Doosri site (jaise NAUX) ka data copy mat karo.
- Download ya scraping tez-raftaar se mat chalao (YouTube/iTunes/MusicBrainz block kar dete hain). Code me dheemi gati rakhi hai.

## 8b. Pehla verified build (7 Dec 2026)

- Candidates ~12,400 -> **8,037 verified songs** (duplicate hataane ke baad), 3,999 pending.
- Language: Punjabi 1451, English 1286, Hindi 1064, Haryanvi 750, Bhojpuri 746, Telugu 593, Tamil 448, Marathi 434, Gujarati 392, Bengali 384, Himachali 288, UK07 276.
- 3,489 artists, 252 ke 10+ songs, 173 ke 20+ songs. Year verified: 5,052 songs.
- Online cross-check (36 songs ka random sample, iTunes ke bahar ke sources se): language 100% sahi mili, jo year mil sake wo sahi, artist me composer/lyricist wali galti mili -> upar ka "dusre naam" rule isi se bana.
- Pending ke kaaran: lang-unverified 2933, artist-unverified 932, artist-language-conflict 86, lang-ambiguous 48.

## 8c. Rescue steps (8 Dec 2026)

Jo songs verify me confirm nahi hue, unke liye 2 rescue step. Rule wahi: confirm nahi to pending, andaza nahi.

**Rescue 1** (JioSaavn + Deezer): song ka naam todkar (poora naam, "-", ":", "|" se bane hisse) search. Hit tabhi maana jaata hai jab song ka naam match ho aur length 6 second ke andar ho. Isse artist aur language ka dusra saboot milta hai.

**Rescue 2** (iTunes keyword, YouTube artist channel, web): iTunes me keyword search (same-recording match). YouTube me "- Topic" ya artist ke apne channel ka same-length upload. Web (Bing) runner pe block ho jaata hai, isliye wo akela kuch confirm nahi karta.

Naye evidence letters: J (JioSaavn) 1, Z (Deezer) 1, X (iTunes keyword) 1.5, Y (YouTube artist channel) 2, B (3+ websites) 1.5. Naam ke liye kam se kam 2 point. Lead artist ke alawa extra naam ke liye M, S ya K chahiye, ya J+Z, ya X+B.

**Natije**
- Rescue 1 ke baad (test run): 8,037 se 9,315 songs, pending 3,999 se 2,843. Language: punjabi 1658, hindi 1565, haryanvi 790, english 1289, tamil 588, bhojpuri 756, telugu 647, marathi 508, gujarati 480, bengali 482, himachali 327, uk07 304. Artists 4,003.
- Rescue 2: har shard me ~245 pending songs search hue, ~40% ko naya saboot mila. Final count abhi bana nahi (neeche dekho).

**Rukawat: GitHub free minutes**
Poora run lagbhag 100+ ghante machine time leta hai. Private repo ke free 2,000 minute/mahina se zyada. 8 Dec ko aakhri step (finalize) isi wajah se start nahi hua: "recent account payments have failed or your spending limit needs to be increased". Yani rescue wala data bana par catalogue file save nahi hui. Artifact download in-app browser se nahi hue.

Weekly chalane ke raaste: (1) pipeline alag public repo me (free, unlimited; app ka code private rahe), (2) har hafte sirf naye songs verify karna (cache se purane skip), (3) mahine ke shuru me reset ka intezaar. Faisla Deepak ka.

## 9. Jaani hui seemayein (honest)

- "100% sahi" ka matlab yahan hai: **har dikhne wale song ke artist/language ke liye kam se kam 2 alag online saboot**. Isse bahar ka koi bhi sahi-galat ka guarantee kisi tool se possible nahi, isliye har run ke baad alag se random sample online cross-check hota hai.
- Kai songs verify nahi ho paate (khaaskar chhote regional/Bhojpuri/Haryanvi). Wo catalogue se bahar rehte hain, galat dikhne se behtar.
- Year sirf unhi songs ka hai jo iTunes/description me mile. Baaki me year khaali. Purane gaano (jaise Chamkila, 80s) ka year iTunes ke compilation/re-release ki date ho sakta hai, asli pehli release se baad ka; "retro" tag phir bhi sahi rehta hai.
- Pehla artist kabhi-kabhi composer ho sakta hai (830 songs me lead ke paas M/S/K saboot nahi, sirf 2 points hain).
- Mood tags verified nahi, sirf inferred.
- iTunes ek IP se kareeb 20 request/min deta hai, isliye bada run kai ghante leta hai.
- YouTube ka data HTML/JSON ke dhaanche pe tika hai, YouTube badle to `tools/yt.mjs` ko theek karna padega.
- YouTube kabhi bhi GitHub ke server ko roke to run ruk jaata hai (fail-fast), purana catalogue safe rehta hai.
