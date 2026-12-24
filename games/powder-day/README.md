# Powder Day

A ski game with friends. Each round everyone builds a ski run, then everyone races down all of them. For 2 to 5 skiers, any of them the computer. Plain HTML, CSS and JavaScript with no build step: open `index.html`. "Powder Day" is a working name.

- `sim.js`: the rules, the skiing and the scoring. Steps of 1/120 s and nothing random. The tuning is in the tables at the top
- `bots.js`: computer skiers and course builders, and each course's par time
- `draw.js`: all the pictures, including the five skiers
- `game.js`: screens, controls, camera and the order of play
- `sound.js`, `share.js`: sound made in code, and the end screen's Share button

## How a round goes

1. Everyone gets the same hand of pieces (jumps, rails, gates, trees, rocks, moguls and ice) and 90 seconds to place them. Whatever is left is placed for them.
2. Everyone skis every run, their own too. On one device, people take turns, and earlier turns come back as ghosts. The computer's skiers go with the first person.

A game is 3 rounds. It's 2 with four or five skiers or three people, and 1 with four or five people.

## Scoring

| | |
| --- | --- |
| Time | 1600 for matching the computer's clean run, up to 30% more for beating it. Each 1% slower loses 2% |
| Finishing order | 500, 250, 100, 50 when more than one is skiing |
| Speed bonus | 30 a second while going flat out |
| Tricks | Spins, flips, grabs, rails, gates and close calls. Each one in a combo raises the multiplier, up to 3×. Repeats are worth half |
| Crash | −150, and the combo in the air is lost |
| Builder | 40 each time another skier crashes on their run |

A combo counts once you've stayed on your feet for 3 seconds, or crossed the finish.

## Controls

| | Keyboard | Touch | Controller |
| --- | --- | --- | --- |
| Steer, or spin in the air | A D or left and right | Left stick | Stick |
| Tuck, or frontflip | S or down | Stick down | Stick down |
| Brake, or backflip | W or up | Stick up | Stick up |
| Jump | Space | Jump | A |
| Grab | Shift or E | Grab | X |
| Pause | P or Escape | Pause | Menu |

## Not done yet

Online play, a picture to share, recorded sounds, and a `picture.png` for the front page.

## Checks

- `node tests/check.js [courses] [first seed]` builds and skis courses without a screen. It fails if a course can't be built or finished, and shows how racing, tricks and a mix score against each other. Run it after changing the skiing, a piece or a score.
- `node tests/play.js [folder] [desktop tablet upright sideways small smallside]` plays a whole game on the real page (needs Playwright), and saves pictures if given a folder.
