# PhET in Platebunken: their simulations on our own server, in Norwegian

Researched and tried 2026-12-26, on a Mac, not yet on the kiosks or the tablet. It goes on from note 33, which said "buy the app for 10 kr".
**Tried** = run here from a plain local server with every other address blocked. **States** = PhET's own page or file says so.

## 1. The short version

1. **Serve them ourselves instead of buying the app.** Each simulation is one HTML file of 2 to 6 MB. It starts with no network. **Tried** on nine; eight without a fault (§4).
2. **They ask nothing outside when told not to.** `yotta=false&allowLinks=false` in the address: no request left. Without it, one of them tried Google Tag Manager and three PhET addresses. **Tried**
3. **They run in a locked frame:** a content security policy with no network at all, and `sandbox="allow-scripts"`. **Tried** on three.
4. **The bokmål is thinner than their list says.** 55 of 128 have a bokmål title. Of the 18 that fit best, 2 are wholly in bokmål and 7 have nothing (§3).
5. **We can put the words in ourselves.** *Density* had no Norwegian; it now runs with ours, put in by the server on the way out. **Tried.** All 18 together hold about 650 short texts.
6. **The licence allows this at home, not in the repo.** CC BY-NC 4.0: free for non-commercial use, with credit. Our repo is MIT, so the files stand on the server and are fetched by a script.
7. **First version:** six simulations in one row, "Prøv selv", behind a switch in /admin (§6).

## 2. Licence, credit, name

- Each file says in its head: *"This file is licensed under Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)"*, and *"Attribution is required near point of use"*. The wording they ask for:
  **"Simulation by PhET Interactive Simulations, University of Colorado Boulder, licensed under CC BY-NC 4.0 (https://phet.colorado.edu)."** It must stand beside the frame.
- Files released before 29 March 2026 are CC BY 4.0 ([PhET, the older licence](https://phet.colorado.edu/en/licensing/html)). The files fetched now are newer, so NC holds for them.
- Changed words are an adaptation. CC BY-NC allows it, and asks us to [say that it was changed](https://creativecommons.org/licenses/by-nc/4.0/legalcode.en) (3.a.1.B): "Norske ord ved Platebunken".
- The name and the logo are trademarks (**states**, in the file). We leave theirs where it is and do not use it as decoration.

## 3. How Norwegian they are

Counted in the files: the simulation's own texts with at least three letters, and how many differ from the English. A word that is the same in both languages
counts as missing, so the true figure is a little better. The menu's common words are not counted.

| Simulation | Texts | Bokmål | Nynorsk | Keys | What it is about |
|---|---|---|---|---|---|
| balloons-and-static-electricity | 17 | **17** | 17 | yes | A balloon on a jumper, on a wall |
| color-vision | 11 | **11** | 11 | yes | Coloured light mixed in the eye |
| gravity-and-orbits | 33 | 31 | 0 | no | Sun, earth, moon |
| projectile-motion | 37 | 33 | 0 | no | A cannon, a pumpkin, a piano |
| pendulum-lab | 34 | 29 | 31 | no | A swing to shorten and load |
| waves-intro | 37 | 29 | 29 | yes | Waves in water, sound and light |
| ph-scale-basics | 26 | 17 | 17 | yes | Sour and basic things from the kitchen |
| forces-and-motion-basics | 47 | 22 | 0 | yes | Tug of war, pushing, friction |
| circuit-construction-kit-dc | 81 | 33 | 37 | yes | Batteries, wires, bulbs |
| friction | 8 | 3 | 0 | yes | Two books rubbed together |
| energy-skate-park-basics | 54 | 4 | 29 | yes | A skater in a bowl |
| states-of-matter-basics | 30 | 0 | 27 | no | Ice, water, steam as particles |
| balancing-act | 20 | 0 | 0 | no | A seesaw |
| magnet-and-compass | 23 | 0 | 0 | yes | A magnet, a compass, the earth |
| density | 83 | 0 | 0 | yes | Blocks in water |
| my-solar-system | 45 | 0 | 0 | yes | Your own planets |
| number-play | 52 | 0 | 0 | no | Numbers to 20 |
| make-a-ten | 18 | 0 | 0 | no | Making tens |

"Keys": with Tab, focus reached the parts of three and of two it did not (**tried** on five). That agrees with feature 1 in [their list](https://phet.colorado.edu/services/metadata/1.3/simulations?format=json&type=html), and the column is read from there.
**The trap:** the skate park has a Norwegian title and "Langsom", but Energy, Grid, Mass and Restart Skater. Look at the picture, not at the title.

**Two ways to put words in.** Older files (number-play, states-of-matter-basics) take `strings={…}` in the address. Newer ones (density, magnet-and-compass, energy-skate-park-basics)
no longer do. For those the server adds one line after `phet.chipper.strings = …` that gives the language `nb` and its words. One method for all is better: the second.

## 4. How they run

- **Ready in** 0.4 to 1.7 s here, and 1.7 to 5.7 s with the processor slowed six times (three files, in the locked frame). Memory for the page's own data 25 to 80 MB.
- **Density needs WebGL** and says so in English when it is missing. The older child's laptop has it (the globe runs there). The tablet must be tried.
- 60 pictures a second were seen, but on a Mac and with little moving. It says nothing about the tablet.
- **build-a-fraction** started, but gave an error under our test. It is an old file; leave it out until it has been looked at.
- **On the tablet in flight mode:** a file can be kept by the page's worker as the games are. Six files are about 25 MB. **Not tried.**
- **PhET's own Android app** ([help](https://phet.colorado.edu/en/help-center/running-sims/android)) lists thirteen languages, and Norwegian is not among them. That is the main reason not to buy it.

## 5. Which, for a child in 2nd to 4th grade

Most of the 128 are for older pupils. *My judgement*, from what is asked of her on the screen and from the aims in note 33 §6:

| First six | Why | Aim |
|---|---|---|
| **Tetthet** (density) | The same question as Glasset, with blocks that differ in one thing only | KM13809 |
| **Ballonger og statisk elektrisitet** | Whole in bokmål; at home with a real balloon in a minute | KM13816 |
| **Energi i skateparken** | Most play in it; draw a track, see where the skater stops | KM13823 |
| **Kretser** (circuits) | A bulb that lights. Beside a real battery, wire and bulb | KM13820 |
| **Magnet og kompass** | One screen, one magnet; a real compass beside it | KM13816 |
| **Vippa** (balancing-act) | Weight and distance; it has a game with levels; also maths | – |

Later: Fargesyn, Krefter, Friksjon, My Solar System. **Not:** number-play and make-a-ten, which our own games do better in Norwegian; area models, fractions with rules, chemistry, atoms.
**What PhET is not:** it asks nothing and tells nothing. Alone it is often two minutes of pulling at things. Each one needs **one question to begin with** ("Får du klossen til å
sveve midt i vannet?") and **one thing to do with real things**. That is what we add, and it is where the weekly plan comes in.

## 6. The smallest first version

- A script fetches six files from PhET to a folder on the server and writes down version and checksum. Nothing in the repo or in the image.
- One route gives a file out with the lock (§1.3), our words, and nothing else. The frame has no access to our page, and our page none to it.
- A row "Prøv selv" in Øv og lek: a picture of our own, the name, one question, one "Prøv på ordentlig". The credit line under the frame. Esc leads back.
- **A switch in /admin**, off. Bedtime closes it as the other games.
- **Kiosk-2 first**, the tablet when it has been tried there.
- **Needs the owner's yes:** a folder for the files is a change in compose, so the release is not routine.

**Against Glasset** (note 33): Density does the blocks well. It has no orange, no potato, no salt, no layers and no kitchen. Those are Glasset's own, and the plain blocks may now go out of it.

## 7. Not established

- How any of them runs on the two kiosks and on the tablet, and whether a finger is enough there.
- Whether Esc and our own keys work while the frame has the keyboard. Esc is likely taken by the frame; it needs a way back that we own.
- What PhET says today about running copies on one's own server: [the licence page](https://phet.colorado.edu/en/licensing) gave no text to a reader without a browser. The licence in the files is clear enough for home use.
- Whether a child of this age learns from them alone at home. Note 33 §5 found no study.
