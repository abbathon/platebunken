# Movement animations: what a real cartwheel looks like, and where the other movements can come from

Researched 2026-12-26. It builds on [38 (turn)](38-turn.md), which found no open animation of a cartwheel and could not reach CMU's recordings.
The question: a first draft of our own exists (a 2D figure drawn from joint positions, hands and feet locked to the mat). What can give it *true* movement, and more skills, with little work?

Markers: **[saw]** = we took the file, parsed it with our own script and looked at the frames. **[page]** = only what a page or licence file states.
**[quoted]** = seen only in a search result. **Judgement** = our own reasoning. Nobody with coaching training has looked at this, and nothing was tried with a child.
About 90 MB was downloaded, one file at a time. No account was made and no terms were accepted.

## 1. The short version

1. **Real cartwheels are there, free, and we have measured 24 of them** from up to seven adults. §3.
2. **Our draft is mostly right.** Order, rhythm between the hands and feet, and lean at the first three contacts are inside what real people do. §3.2.
3. **Four things to change:** the last foot lands too late and with the body too upright; the hands stand too close; the body never turns (real people start and end
   facing along the line); and «Vanlig fart» is nearly a third too quick. The first two were tried on a copy and hold together. §3.3.
4. **The find of the day is recorded children:** Kinder-Gator 2.0, eight children of 5–10, CC BY 4.0. It has hopping on one foot, star jumps, hopscotch and skipping steps. §2.1.
5. **Four sources cover 8 of our 13 movements** and may lie in a public repo with credit: CMU, Kinder-Gator 2.0, 100STYLE, HDM05. In their own folder, *not* under our MIT licence. §2.3.
6. **We found no recording** of a bear walk, a hare jump, or feet jumping side to side with the hands on the mat. Those are drawn from eight stills of an *adult*, clicked by hand. §6.
7. **No animation library beats our hundred lines.** §4. **No ready-made drawings** are worth taking either, except two small icons. §5.
8. **Smallest next step:** the changes of §3.3 in `hjul.html`, then the forward roll from the JSON that already lies in `turn/data/`. §7.

## 2. Recorded movement

### 2.1 Worth having

| Source | Which of ours, by file | Format, size | Who moves | Does it answer? |
|---|---|---|---|---|
| **[CMU](http://mocap.cs.cmu.edu/)**, BVH by cgspeed, [mirror](https://github.com/una-dinosauria/cmu-mocap) | **Cartwheel** 49_06–08, 87_05, 88_05, 88_07, 88_09, 90_02–04, 144_01–02. **Forward roll** 90_33, 90_34 (named "wide leg roll"). **Hop** 49_02, 132_23–28. **Hopscotch** 75_13. **Star jump** 22_16. **One leg** 49_18–20. **Handstand, free** 88_02, 85_05. Dance 60, 61, 93 | BVH, 0.1–5 MB each, 120 a second | Adults by size. The list says "gymnastics", "acrobatics" | CMU's own server: **no**, again. The mirror: yes [saw] |
| **[Kinder-Gator 2.0](https://zenodo.org/records/4079507)** | **Hop** `jump_with_left_leg`, `…right_leg`. **Star jump** `jumping_jacks`. `hop_scotch`, `skip`, `balance_walk_on_beam`, `broad_jump_fwd_two_feet`, `happy_walk` | BVH, FBX, CSV. One zip of 2.4 GB; single files can be taken out of it by byte range | **Eight children, 5–10 years** ([paper](https://zenodo.org/records/4572716)), and nine adults | Yes [saw] |
| **[100STYLE](https://www.ianxmason.com/100style/)** | **Two feet, sideways** `TwoFootJump_SW`. **Hop** `LeftHop_*`, `RightHop_*`. `Skip_*`, `Balance_*` | BVH, 1–10 MB each, 60 a second | One actor | Google Drive said "Quota exceeded". [Zenodo](https://zenodo.org/records/8127870): yes [saw] |
| **[HDM05](https://resources.mpi-inf.mpg.de/HDM05/)** | **Skipping rope** scene 3-10, 13 takes. **Cartwheel** 28 cuts, scene 5-3. Hop, `jumpingJack1Reps` (52), waltz and cha-cha 3-1 | ASF/AMC, C3D | **"five non-professional actors"** | **Refused today (403).** The Internet Archive had the pages and one short rope file [saw]. Its long files are cut at 1 MB, so the cartwheels were not reached |
| **[SFU](https://mocap.cs.sfu.ca/)** | **Cartwheel** 0007_Cartwheel001. **Skipping rope, two feet** 0005_JumpRope001. **Bridge from standing** 0018_Bridge001. Two-foot jumps, one foot, skipping | BVH 0.6–2.4 MB | Adults, 18–30, ages given | Yes [saw] |
| **[ACCAD, Ohio State](https://accad.osu.edu/research/motion-lab/mocap-system-and-data)** | **Cartwheel** Female1_D6. Skipping steps A13, hop B17 | BVH, 5 MB zip | One woman | Yes [saw]. Its crawl is on the belly |
| **[Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app)**, some from [Quaternius](https://quaternius.com/packs/universalanimationlibrary.html) | `jumping-jacks`, `dance-simple`, `dance-charleston`, `roll`, `tightrope-walk` | GLB, 60–95 kB each | Made for games. Which are recorded: not stated for each | Yes. Only listed, not opened |

**A trap:** CMU's "bear" files (28_11, 54_02) are a person *standing* and pretending to be a bear, and its crawl (111_03) is on the knees [saw].

### 2.2 The licences, in their own words

| Source | Words | Raw files in our public repo? | Joint angles from them? | Credit |
|---|---|---|---|---|
| CMU | "free for all uses"; "may be copied, modified, or redistributed without permission"; "you may not resell this data directly, even in converted form" ([front page](http://web.archive.org/web/20261125080829/http://mocap.cs.cmu.edu/), [FAQ](http://web.archive.org/web/20261207122856/http://mocap.cs.cmu.edu/faqs.php), archived this month). The converter adds no terms ([READMEFIRST](https://github.com/una-dinosauria/cmu-mocap/blob/master/READMEFIRST.txt)) | **Yes** | **Yes** | "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." |
| Kinder-Gator 2.0 | `cc-by-4.0` (Zenodo record) | **Yes** | **Yes** | Title, link, licence, and that we changed it |
| 100STYLE | "Creative Commons Attribution 4.0" | **Yes** | **Yes** | "The 100STYLE Dataset - Ian Mason" |
| ACCAD | "Creative Commons Attribution 3.0 Unported" | **Yes** | **Yes** | "Open Motion Project by ACCAD/The Ohio State University" |
| HDM05 | "Creative Commons Attribution-ShareAlike 3.0 Unported" ([archived](http://web.archive.org/web/20250819000603/https://resources.mpi-inf.mpg.de/HDM05/)) | **Yes**, same licence | **Yes, and that file stays BY-SA** | "The data used in this project was obtained from HDM05", and their report |
| Mesh2Motion | "CC0 1.0 Universal" for "all 3d models, blend files, rigs, animations" | **Yes** | **Yes** | None needed |
| SFU | "free for research purposes … cannot be used for commercial products or resale" | **No** | **No.** Numbers we measured are facts and may be told (Judgement) | – |

### 2.3 What that means for an MIT repo (Judgement, not legal advice)
- MIT lets anybody sell copies. CMU does not, and BY-SA wants the same licence kept. So **movement data goes in its own folder with a `LICENSES.md`**, and our MIT line says "the code".
- One JSON file for each movement, with source, credit and terms *inside* it. Ours in `turn/data/` are made so. A movement is about 18 kB.
- The credits also go on a page a visitor can see.

### 2.4 Looked at, and not for us

| Source | Why not |
|---|---|
| [AMASS](https://amass.is.tue.mpg.de/license.html) | "may not be reproduced, modified and/or made available in any form to any third party". It collects other people's recordings, so go to the originals |
| [KIT](https://motion-database.humanoids.kit.edu/) | Has the tags *cartwheel, handstand, jumping jack, dance*. Downloads need an account ([FAQ](https://motion-database.humanoids.kit.edu/faq/)). No licence for the files found. **Left alone; a person could sign up** |
| [LAFAN1](https://github.com/ubisoft/ubisoft-laforge-animation-dataset) | CC BY-NC-**ND** 4.0: nothing changed may be shared. Walking, falling, fighting, dance |
| [Bandai Namco](https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset) | CC BY-NC 4.0. Walks, bows, short dances |
| [AIST++](https://google.github.io/aistplusplus_dataset/factsfigures.html) | The joints are CC BY 4.0, but [AIST](https://aistdancedb.ongaaccel.jp/terms_of_use/) wants a contract when anything made from its films goes into a "product or service". Only dance |
| [BONES-SEED](https://bones.studio/info/seed-license) | Only for academic users and small companies: others "are NOT granted any rights" |
| Mixamo | Adobe's own page refused us. A [post on Adobe's forum](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775): the one thing you cannot do is "distribute the raw character and animation files". Not in a public repo |
| [FineGym](https://sdolivia.github.io/FineGym/), [Fit3D](https://fit3d.imar.ro/), [AthletePose3D](https://github.com/calvinyeungck/AthletePose3D) | Labels on films (BY-NC); gym exercises behind a login; "non-commercial and scientific research purposes only" |
| [mocapdata.com](http://mocapdata.com/) | Free part: walks, falls, football. Rhythmic gymnastics and rope are the paid packs. The licence page says both BY and BY-SA |
| [KayKit](https://kaylousberg.itch.io/kaykit-character-animations), [Kenney](https://kenney.nl/assets/animated-characters-1) | CC0, but for games: the pages name none of our movements |
| Kinder-Gator 1 (2018) | Children, but from a Kinect, with "unstable foot contacts" by the later paper. Its link is dead |
| Berkeley MHAD, Rokoko, Truebones | Did not answer; needs its own program; no licence text found. Not judged further |

## 3. A real cartwheel against our draft

### 3.1 How it was measured [saw]
- **24 wheels:** 19 from CMU (subjects 49, 87, 88, 90, 144), 1 from ACCAD, 4 from SFU. Our own reader, plain Python, no packages.
- **One rule for all:** a hand or foot is *down* while it is low and moves slower than 1 m/s. The line goes from the first hand to the last foot. Lengths are in **leg lengths** (hip joint to ankle).
- **"The whole"** runs from the trunk leaning 15° to it being back within 15° of upright. The draft was measured with the same words, by a script that runs its own code.
- **"Real"** below is the middle of the seven performers' own middles, then the lowest and highest single wheel.
- With the limit at 0.8 or 1.25 m/s instead, the CMU numbers for the last foot and for the distance between the hands hardly move. The lean at the *first* hand (97–128°) and foot to foot (.68–.79) do: do not trust those to the digit.

### 3.2 Number by number

| | Real | Lowest – highest | Draft | Verdict |
|---|---|---|---|---|
| Order | hand, hand, foot, foot, in all 24 | – | the same | Right |
| First hand, share of the whole | .28 | .23 – .36 | .23 | A little early |
| Second hand | .40 | .34 – .49 | .37 | Right |
| First foot | .65 | .57 – .73 | .72 | Late, inside |
| **Last foot** | **.86** | .75 – .90 | **.95** | **Too late, outside** |
| Between first hand (0) and last foot (1): second hand | .23 | .09 – .47 | .19 | Right |
| … first hand leaves / first foot lands / second hand leaves | .46 / .67 / .72 | wide | .51 / .68 / .69 | Right |
| … quite upside down | .33 | .18 – .49 | .35 | Right |
| Trunk at hand 1 (0° up, 180° upside down) | 108° | 87 – 134 | 105° | Right |
| Trunk at hand 2 | 162° | 137 – 193 | 166° | Right |
| Trunk at foot 1 | 235° | 223 – 273 | 255° | Inside, a little far round |
| **Trunk at foot 2** | **309°** | 262 – 332 | **333°** | **Too upright, outside** |
| Elbow while carrying, average | 145° | 117 – 176 | 166° or more | Keep ours, see below |
| Front knee as hand 1 lands | 134° | 102 – 172 | 122° | Right |
| Knee of the foot that lands first | 133°, then bends to 118° | 108 – 163 | 109°, then 102° | Lands too bent |
| Front foot → hand 1 | .65 legs | .29 – .98 | .67 | Right |
| **Hand 1 → hand 2** | **.82** | .56 – 1.08 | **.63** | **Close together** |
| Hand 2 → foot 1 | .80 | .39 – .98 | .95 | Long, inside |
| Foot 1 → foot 2 | .61 | .32 – .95 | .78 | Inside |
| Legs apart, widest / upside down | 125° / 98° | 96 – 150 / 59 – 120 | 153° / 92° | Widest is generous |
| Hips above the floor, upside down | 1.13 legs | 1.02 – 1.26 | 1.31 | Follows from a child's body, below |
| Lowest point inside the head | .58 legs up | .41 – .75 | .35 (top of the hair .15) | **Clear of the floor in both.** Ours hangs lowest |
| **How much of the hip width we see from the side:** hand 1 / up / foot 2 | **.32 / .98 / .61** | .02–.62 / .83–1 / .07–.90 | **1 / 1 / 1** | **Wrong: it never turns** |
| From first hand to last foot | 1.05 s | .83 – 1.41 | .93 s | Inside |
| **The whole** | **1.8 s** | 1.53 – 2.31 | **1.28 s** at «Vanlig fart» | **Too quick** |
| How far a hand or foot lands beside the line | .46 legs, about 35 cm | .13 – .87 | 0 | Worth knowing: grown-ups miss the line too |

- **The elbows are not as bent as they look.** In CMU's files a straight standing arm reads only about 150–170°, and its model has no collar bone. In the two sources *with* a collar bone the carrying
  arms average 157–176°. The federation asks for straight arms (38, §2.3). Keep ours straight.
- **CMU's hands float** 10–25 cm over the floor, for the same reason. So the recording must not be played back as it is: take times and angles from it, and let our own locking put the hands on the mat.

### 3.3 What to change in `hjul.html`
1. **Last foot.** Trunk keys: `[.26,108],[.38,162],[.475,180],[.57,194],[.68,238],[.88,309],[1,360]`. The landing knee goes from 109° to 155° by itself.
2. **Places.** `F2` 1.38 → **1.49**, `SB` 2.42 → **2.34**. `F1`, `MA`, `MB` stay. (Counted in shoulder widths instead of legs, `F2` would be 1.43. Between the two is fine.)
3. **Time.** After 1, a time map moves the four landings from .26/.38/.68/.88 to about **.31/.42/.64/.83**. «Vanlig fart»: divide by **2.1** seconds, not 1.5.
4. **Let the body turn.** Multiply hip and shoulder width by a curve: about .3 at the start, 1 from the second hand to the first foot, .5 at the end. The face turns with it. This is the biggest difference to the eye.

**Tried on a copy:** 1 and 2 together. Arms stay straight (.997 and .994 of full length), nothing goes through the mat, the head comes up a little, the hips move more evenly. **Not tried:** 3 and 4. Run `se.py` after them.

### 3.4 Who moves, and what that means for a child
- **Adults, all.** Legs of 75–86 cm. SFU states 18–25 years and 175 cm. CMU does not describe them; "gymnastics" and "acrobatics" suggest trained people (Judgement).
- **Our figure's body is a child's, so keep it.** Two of the recorded children (legs 54 and 66 cm): trunk .52–.59 of the leg, arm to the wrist .58–.61. Adults: trunk .44–.53. The draft: .60, and .72 to the hand.
- **This is the finished cartwheel, not a first one.** A beginner's is lower, bent and round a ring, and no recording of that was found. «Lavt hjul» rests on the federation's words, not on data.
- **HDM05's 28 cartwheels by non-professionals** would be the better pattern. Worth asking the server again another day.

### 3.5 The roll and the hop [saw]

| | CMU 90_34, forward roll, adult | |
|---|---|---|
| Share of 2.0 s | hands .17, feet leave .21, head lowest .45, shoulders .50, hips .54, feet down .79, stands 1 | The arms *bend* here, to 72°. In a cartwheel they do not |
| Head | The point inside the head comes to .14 legs (12 cm) over the floor, about level with the shoulders | Whether the head touches cannot be told. NGTF: the top of the back meets the mat (38, §2.5) |
| Standing up | Without hands. For a child: stop in a squat | |

| | Leg | Time from hop to hop | In the air |
|---|---|---|---|
| Child 001, left foot (Kinder-Gator 2.0) | 54 cm | .47 s | .19 s |
| Adult, CMU 49_02 | 84 cm | .53 s | .14 s |
| Adult skipping rope on one leg, HDM05 | 81 cm | .59 s | .33 s |

### 3.6 The files, in the report folder's `turn/data/`
| File | What | May it leave the house? |
|---|---|---|
| `bvh.py`, `asf.py`, `hjul_maal.py`, `utdrag.py`, `utkast_maal.mjs` | Readers, the measuring, a cutter for any piece of any BVH, and the same measuring of our draft | Ours |
| `cmu-144_01-hjul.json`, `cmu-144_01-hjul-og-utkast.svg` | 40 frames of one calm cartwheel, and the picture: recorded above, draft below | Yes, with CMU's credit. Not for sale |
| `cmu-90_34-forlengs-rulle.json` | 40 frames of the roll | The same |
| `kindergator2-child002-hink-venstre.json` | 40 frames of a child hopping | Yes, CC BY 4.0 |

No SFU data is saved there.

## 4. Libraries that draw or play movement

Sizes counted from npm today, as sent / packed with gzip. "Beats us" = beats the about 100 lines we have.

| | Licence | Size | Offline | Editor | Beats us? |
|---|---|---|---|---|---|
| **Our canvas and two-bone reach** | MIT | About 10 kB for the whole page | Yes | None. Key poses in a list | – |
| [Rive](https://rive.app/pricing), lite | MIT player | 1,450 kB / 510 kB | Player yes | Own editor. "Free exports play a Rive splash screen" | **No.** A logo before every cartwheel, and it knows nothing of our data |
| [Lottie](https://www.npmjs.com/package/lottie-web), light | MIT player | 168 / 46 kB | Yes | After Effects or an online editor | **No.** Plays finished films. Cannot lock a hand or change the speed of one part |
| [LottieFiles](https://lottiefiles.com/page/license) | Lottie Simple License: free to share, but under the same terms | – | – | – | **No.** Whether it has a cartwheel was not seen |
| [Spine](https://esotericsoftware.com/spine-runtimes-license) | Not open: "each user of the Products obtains their own Spine Editor license" | 194 / 56 kB | Yes | 379 dollars for Professional | **No.** Cannot go with MIT |
| [DragonBones](https://github.com/DragonBones/DragonBonesJS) | MIT | Needs PixiJS | Yes | Its own README now points to another program, LoongBones | **No** |
| [PixiJS](https://www.npmjs.com/package/pixi.js) | MIT | 919 / 257 kB | Yes | None | **No.** One figure does not need it |
| [three.js](https://www.npmjs.com/package/three) with glTF or BVH | MIT | 2,176 kB before packing, and 120 kB for glTF or 11 kB for BVH | Yes | None | **No** for the page: 3D for a weak laptop and a 2 GB tablet, to show a flat drawing. Fine as a *viewer* on a developer's machine |
| SVG and our own code | – | 0 | Yes | None | The same thing. Canvas is there already |
| Small libraries for 2D reach or BVH | – | – | – | – | Found none worth having: the npm package `bvh-parser` is empty, [`closed-chain-ik`](https://www.npmjs.com/package/closed-chain-ik) (Apache-2.0) is for 3D robots. Our own BVH reader is about 70 lines, and runs once, not on the page |

**Blunt:** the hard part is true poses, not drawing. No library brings those. **How our draft runs on the two laptops and the tablet was not measured.**

## 5. Ready-made pictures and animations

| Source | Covers | Licence | Use? |
|---|---|---|---|
| [wger](https://wger.de/) (989 exercises, asked today) | *Bear Walk 2, Wall Handstand, Handstand, Back bridge, Jump rope*: text **without** pictures. Jumping jacks: two pictures | CC BY-SA 4.0 for each | **No.** For adults at a gym |
| [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (897) | Star jump, rope, frog hops, sideways hops: two photos each. No cartwheel or roll | Text is public domain. Photos: "**Do not assume they are public domain**" | **No** |
| Commons, [cartwheel](https://commons.wikimedia.org/wiki/Category:Cartwheel_(gymnastics)) and [gymnastics animations](https://commons.wikimedia.org/wiki/Category:Gymnastics_animations) | Small GIFs cut from films of real people, some of athletes. One we opened is a street show | Mostly CC BY-SA 3.0 | **No.** Blurred, and strangers |
| Commons, the row of six figures (38, §5) | Cartwheel | CC BY-SA 4.0 | **Yes, still**, for paper |
| Commons, [three-ball cascade](https://commons.wikimedia.org/wiki/File:3-ball_cascade_movie.gif) | Juggling, plain lines | CC BY-SA 3.0 | As a check on our own |
| [OpenMoji](https://openmoji.org/) 1F938, 1F939 | Cartwheel, juggling. One still each, 2 kB SVG | CC BY-SA 4.0 | **Perhaps**, as icons on the cards |

Nothing covers the list, and nothing looks like the rest of the house. Drawings of a figure the child knows are friendlier than any of these (Judgement).

## 6. Making our own

### 6.1 Film to joints, by machine

| Tool | Licence | For us |
|---|---|---|
| [Sports2D](https://github.com/davidpagnon/Sports2D) | BSD-3 | The closest fit: one camera, seen from the side, runs at home. But its own page says "**Upside-down or sideways poses are not well detected**" and lists "acrobatic motion" as not validated |
| [Pose2Sim](https://github.com/perfanalytics/pose2sim), [FreeMoCap](https://github.com/freemocap/freemocap) | BSD-3; AGPL-3.0 | Several cameras, measured in. Too much for one family (Judgement) |
| [MMPose with RTMPose](https://github.com/open-mmlab/mmpose) | Apache-2.0 | A toolbox for programmers. No test on handstands was found |
| MediaPipe | Apache-2.0 | 38, §6.3: a hidden head is out of its scope |

A 2026 paper on trampoline gymnastics got 19.6 % better results only after training a model on its own made-up pictures ([arXiv 2604.01322](https://arxiv.org/abs/2604.01322) [quoted]). So: worst exactly where we need it.

### 6.2 Film to joints, by hand: the better way
1. An **adult** or a club coach does the movement once, seen straight from the side, camera on a table.
2. Eight stills. A small page of our own, on the laptop: click 13 joints in each. That is about 100 clicks.
3. The clicks become key poses. Our code fills in between, and locks hands and feet.

It works upside down, needs no model and no licence. It is as true as the clicks: good for shape and order, weak on timing.

### 6.3 The privacy rule
- **The child need not be filmed at all.** An adult's bear walk teaches the same thing.
- If the child wants to: the film never leaves the house and is deleted when the clicks are done. **A phone breaks that rule by itself** if it copies its pictures to a cloud. Use the laptop's camera, or switch the copying off first.
- Only the joint list is kept, with no name.

**Better than recordings?** No, where a recording exists. For the three movements we found no recording of, it is the only way we found.

## 7. Recommendation

### 7.1 Use, in this order
1. **Our own figure**, corrected by §3.3.
2. **CMU** for cartwheel, roll, handstand and one leg.
3. **Kinder-Gator 2.0** for hop and star jump: children, moving as children do.
4. **100STYLE** and **HDM05** for two-foot jumps and the rope.
5. **Eight stills of an adult**, clicked, for the rest.

### 7.2 Movement by movement
"Hours" is for an agent with the scripts above, looking at the frames included. Basis: today it took about 8 minutes from the first download to 19 measured wheels. A person's time is written out. All are estimates.

| Movement | Source | Licence | Hours | How sure |
|---|---|---|---|---|
| Cartwheel | The draft and §3.3. CMU 144_01 as pattern | Ours, CMU credited | 0.3 | **High** |
| – low, round a ring | The draft's «Lavt hjul», own poses. Seen from above for the ring | Ours | 0.5 | Low. Have a coach look |
| Bear walk | Eight stills of an adult | Ours | 0.4, and a person 15 min | Fair |
| Hare jumps | The same | Ours | 0.4, and a person 15 min | Fair |
| Feet side to side over a line | Standing: 100STYLE `TwoFootJump_SW`. Hands on the mat: stills | CC BY 4.0; ours | 0.2; 0.4 and 15 min | High; fair |
| Forward roll | CMU 90_34, JSON ready. End in a squat | CMU | 0.3 | **High** for the movement, fair for the neck |
| Skipping rope | HDM05 3-10 or a two-foot jump. The rope is not recorded: draw one turn for each jump | CC BY-SA 3.0 | 0.4 | Fair. Our one file is on one leg |
| Hop on one foot | Kinder-Gator 2.0, JSON ready | CC BY 4.0 | 0.2 | **High** |
| Handstand against a wall | CMU 88_02 (free, held some 5 s) for the shape. Walking the feet up: own poses | CMU; ours | 0.5 | Fair |
| Star jump | Kinder-Gator 2.0 `jumping_jacks`, seen from the front | CC BY 4.0 | 0.2 | **High** |
| Balance on one leg | CMU 49_18 | CMU | 0.1 | **High** |
| Bridge | Own poses: lying, then up. Few and gentle (38, §2.5) | Ours | 0.3 | Fair. The recorded one goes down from standing: too hard |
| Juggling | Arithmetic: three balls, each thrown in an arc | Ours | 0.3 | High |
| Simple dance steps | Mesh2Motion `dance-simple`, or Kinder-Gator's `skip` and `happy_walk` | CC0; CC BY 4.0 | 0.3 | Fair. The GLB was not opened, and needs a reader |

### 7.3 The smallest next step
§3.3 in `hjul.html`, then a side by side look with the SVG in `turn/data/`. After that, let the same figure play `cmu-90_34-forlengs-rulle.json`. If two so different movements work, the rest is a list.
**Before the child sees them:** a parent looks at each one, and the coach at the club at the cartwheel, the roll and the handstand.

### 7.4 Do not use
- **AMASS, LAFAN1, Bandai Namco, SFU, Mixamo files** in the repo: their terms say no.
- **CMU's "dive over roll"** (127_23, 128_10) or its flips: true movements, and wrong to show a child of 7.
- **Raw playback** of any recording: hands float and feet slide.
- **Rive, Spine, three.js** on the page. **A pose model** on a film of the child.

## 8. What we could not establish
- **Children doing cartwheels, rolls or handstands**, recorded: found none, open or closed.
- **A beginner's low cartwheel** as data. HDM05's non-professionals come closest, and that server refused us.
- **Who the CMU performers are**, and whether seven subject numbers are seven people. CMU says the same person may have more than one.
- **Whether the head touches** in the recorded roll, and exactly how high a head hangs in the cartwheels: the files have one point *inside* the head.
- **Whether children were asked in the right way** in Kinder-Gator 2.0. The paper has an appendix on recording children; we did not find a line on consent in our search of it.
- **KIT's cartwheels and their licence**: behind an account. **Mixamo's own terms**: the page refused us. **Whether CC BY-SA 3.0 joint angles are a "changed version"** in law: we treat them as one.
- **How fast our page runs** on the laptops and the tablet.
- **Not looked at:** Open Peeps, Humaaans, health authorities' exercise sheets beyond note 38, and whether Rive's editor runs without a net.
