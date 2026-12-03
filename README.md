# Class Activity: Vibe Coding a Board Game

Vibe Coding class activity for the CS482 Software Engineering course at Loyola University Maryland.

Your team will choose a classic board game from a menu and build a playable web prototype of it, working with an LLM.


## Recommended Language: JavaScript

Students are encouraged to use JavaScript (frontend only), but they may choose any language they prefer.

JavaScript is suggested because:

* Fast to prototype
* Minimal setup
* Easy to run in a browser
* Great for quick game loops and objects

---

## Learning Objectives

Students will:

1. Experience emergent design through vibe coding.
2. Observe how planning decisions generate better code.
3. Practice making the LLM justify its solution.
4. See how structured SE practices can make vibe coding more effective.

---

## Team Structure

Same team as your Software Engineering Team Project, but only 1 computer. One person can code, rotate the coder at each iteration.

---

## Activity Overview

* **Duration:** about 60 minutes
* **Teams:** 4 students
* **Format:** Plan → Code → Reflect → Discuss

| Block | Time |
|---|---|
| 1. Introduction | 5 min |
| 2.1 Choose a game, setup, and project management | 10 min |
| 2.2 – 2.3 Four iterations | 4 × 8 min |
| 3. Reflection and discussion | 10 min |
| Buffer / polishing | 3 min |

---

## 1. Introduction (5 minutes)

Vibe coding is a new concept for writing code mainly by interacting with LLM.  Vibe coding does not eliminate the need for programming expertise (or know-how), but it allows developers to greatly increase their productivity (if done properly) [[Sarkar & Drosos, 2025](https://arxiv.org/html/2506.23253v2)].

The following are great tips to keep in mind when doing vibe coding [[Yang, 2025](https://creatoreconomy.so/p/12-rules-to-vibe-code-without-frustration)]:
* Start with some Project Management 
* Keep your tech stack simple
* Give LLM the right context (rules and docs)
* Ask for a solution without coding, and select or direct the LLM to the simplest one.
* Ask to break the solution into smaller tasks.
* Ask to code the tasks.
* Test ruthlessly at every change

For this activity, we will build a web app board game prototype. Your team chooses the game from the menu below. I recommend using simple JavaScript, but you are free to choose any programming language.

> In this activity, I will give prompt examples like this. You are free to modify or create your own prompts.

---

## 2. Iterative Development of the Board Game (Structured Vibe Coding)

To align with software engineering practices, the game will be developed in **four iterations**. Each iteration follows the tips above: ask for a solution without coding, break that solution into smaller tasks, code those tasks, and write tests.

---

### 2.1 Choose Your Game and Setup (5 mins) 

Quickly discuss with your team which programming language and LLM you are going to use, and **pick one game** from the menu:

| Game | Players | Difficulty | Where LLMs (and humans) usually slip |
|---|---|---|---|
| [Snakes and Ladders](#snakes-and-ladders) | 2 to 4 | Easy | Exact finish, extra turns, jumps and where they end |
| [Mastermind](#mastermind) | 1 (code breaker) | Easy | Feedback pegs when the code has repeated colors |
| [Connect Four](#connect-four) | 2 or vs. computer | Easy to medium | Diagonal win detection, full columns |
| [Yahtzee](#yahtzee) | 1 or 2 | Medium | Straights and full houses with repeated dice |
| [Battleship](#battleship) | vs. computer | Medium | Ship placement validity, "sunk" detection |
| [Othello](#othello) | 2 or vs. computer | Hard | Flipping in all 8 directions, forced passes |

You only have about 8 minutes per iteration, so choose a game you can realistically finish. A game that is a little too easy leaves time for polishing; one that is too hard may leave rules unfinished. Teams may also propose their own board game, if the instructor approves it.

Whichever game you pick, the first rule of this activity is that **your game rules are the source of truth**. Copy the rules block for your game below and paste it to the LLM. Tell it to follow the rules as written and to ask you before changing or inventing any rule.

Your first prompt to the LLM should tell it that you are doing a software engineering classroom code activity (duration about 60 min) to create a board game in your chosen language.

> I am a senior college student doing a vibe coding class activity in a software engineering course. We are going to develop a board game in JavaScript (browser) using a team of 4 people, but only 1 computer. This activity will be about 60 minutes long, split into four iterations of about 8 minutes. The game must be simple enough to grow in noticeable increments. The game is [YOUR GAME]. The rules follow, and they are the source of truth. Do not change or invent rules without asking me.

Then paste your game's rules block and decide as a team:
* Two humans sharing the keyboard, or a human against a computer opponent? (There is no right answer; for some games having two or more human players may be easier, for others the computer opponent may be easier.)
* What your computer opponent's strategy might be (random first, smarter later).

**Important:** GitHub is your friend here. I recommend setting up a repo for your code activity. If anything breaks (and LLM will break your code more often than you expect), you can revert to a previous commit.

#### **Project Management (5 min)**

The LLM can help more than just coding in our development process. Let's make it do the project management work as well.

Give prompts to your LLM to generate text files (or MD files) for the following:
* Requirements (at a high level) for this software
* Divide the work into 4 iterations of 8 minutes.

> Create the requirements (in high-level) for this game based on the rules I gave you. Divide it into four iterations of 8 minutes, where each iteration delivers working, testable behavior.

Read and double-check the requirements, and if the proposed iterations make sense (ask to change if not). Watch out for an LLM that tries to put everything in the first iteration, or that leaves the computer opponent and win detection too late to finish.
Save it in a file (or files) and use it as your guide for implementing this software.

Ask the LLM to create a minimal starter template without any features (very important to not jump the gun), but with a nice looking interface for the main page.

> Generate a minimal starter template with no features, just a skeleton for the initial page. But make the web page look nice and pretty. Please use the current version of Bootstrap.

---

### The Game Menu

Each game has its **rules**, a **reference check** (a small worked example to verify your LLM's code), and a **possible growth path**. The LLM may propose a different split, and that is fine as long as every iteration delivers something that works.

#### Snakes and Ladders

**Rules.**

* The board has **100 squares**, numbered 1 to 100. Players (2 to 4) start **off the board on square 0** and take turns.
* On a turn, roll **one six-sided die** and move forward that many squares. (The dice must be replaceable by a scripted sequence of rolls so the game can be tested.)
* After moving, if the player lands on the bottom of a **ladder** they climb to its top, and if they land on the head of a **snake** they slide to its tail. A jump happens **once** (the destination never triggers another jump).
* A player must land **exactly on square 100** to win. If a roll would take the player past 100, the player **stays where they are**.
* Rolling a **6** gives the player **another turn** (after any snake or ladder move).

| Ladders (bottom → top) | Snakes (head → tail) |
|---|---|
| 4 → 14 | 17 → 7 |
| 9 → 31 | 54 → 34 |
| 21 → 42 | 62 → 19 |
| 28 → 84 | 64 → 60 |
| 51 → 67 | 87 → 24 |
| 71 → 91 | 93 → 73 |
| | 95 → 75 |
| | 98 → 79 |

**Reference check.** One token, scripted rolls:

| Start square | Roll | Expected result |
|---|---|---|
| 0 | 4 | Lands on 4 (ladder), climbs to **14** |
| 14 | 3 | Lands on 17 (snake), slides to **7** |
| 7 | 2 | Lands on 9 (ladder), climbs to **31** |
| 94 | 4 | Lands on 98 (snake), slides to **79** |
| 97 | 4 | Would reach 101, so the token **stays on 97** |
| 97 | 3 | Reaches 100, **the player wins** |
| 5 | 6 | Moves to 11, and the player gets an **extra turn** |

Two players, scripted rolls in order: 3, 4, 6, 1, 2. Expected: A moves to 3. B moves to 4, climbs to 14. A rolls 6, moves to 9, climbs to 31, and rolls again: 1, moves to 32. B rolls 2 and moves to 16. Final positions: **A on 32, B on 16**.

**Possible growth path.** (1) Board and one token moving with the die, (2) snakes and ladders, (3) exact finish, extra turn on 6, and win detection, (4) 2 to 4 players, plus a simulation that plays 1,000 games with seeded dice and reports the average game length.

#### Mastermind

**Rules.**

* The computer picks a secret code of **4 pegs**, each one of **6 colors** (R, G, B, Y, O, P). Colors **can repeat**.
* The player has **10 guesses**. After each guess, the game gives feedback:
  * **Black peg:** a peg of the right color in the right position.
  * **White peg:** a peg of the right color in the wrong position.
* Each peg in the secret code and in the guess can be counted **only once** (a peg that earned a black peg cannot also earn a white one, and a repeated color cannot be over-counted).
* The player wins by getting 4 black pegs, and loses after 10 wrong guesses.

**Reference check.**

| Secret | Guess | Expected feedback |
|---|---|---|
| R G B Y | R G B Y | 4 black, 0 white (win) |
| R G B Y | B Y R G | 0 black, 4 white |
| R R B B | R R R R | 2 black, 0 white |
| R R G B | R G R R | 1 black, 2 white |

The last two rows are the classic trap: an implementation that counts colors carelessly will report too many white pegs.

**Possible growth path.** (1) Secret code and a guess input, (2) feedback calculation, (3) win/lose and the guess history, (4) the computer as code breaker, or a hint button.

#### Connect Four

**Rules.**

* The board has **7 columns and 6 rows**, empty at the start. Two players, **Red** (moves first) and **Yellow**, alternate turns.
* A move chooses a column, and the disc falls to the **lowest empty cell** in that column. Choosing a full column is illegal (the player does not lose the turn, and must choose again).
* A player wins by having **4 discs in a row**, horizontally, vertically, or diagonally (in either direction). The game ends immediately.
* If all 42 cells are full and nobody has won, the game is a **draw**.
* Computer opponent: level 1 plays a random legal column. Level 2 wins immediately if it can, otherwise blocks the opponent's immediate win, otherwise plays randomly.

**Reference check.** Columns are numbered 0 to 6 from left to right, and rows are counted from the bottom (row 0).

| Moves (columns, in order) | Expected result |
|---|---|
| 3, 3, 4, 4, 5, 5, 6 | Red wins on move 7 (bottom row, columns 3–6) |
| 0, 1, 1, 2, 3, 2, 2, 3, 3, 6, 3 | Red wins on move 11 with a diagonal: (row 0, col 0), (1, 1), (2, 2), (3, 3), and nobody wins earlier |
| 0 played 7 times | The 7th move in column 0 is illegal |

**Possible growth path.** (1) Board, turns, and dropping discs, (2) win and draw detection, (3) computer opponent, (4) undo, winning-line highlight, and score.

#### Yahtzee

**Rules.**

* A game has **13 turns**. On each turn, the player rolls **5 dice**, may keep any dice and re-roll the others, up to **3 rolls in total**, and must then score the result in one **unused** category. A category can be used only once per game, and a player may score **0** in a category if nothing fits. (The dice must be replaceable by scripted rolls so the game can be tested.)
* The categories and their scores:

| Category | Requirement | Score |
|---|---|---|
| Ones to Sixes | Any dice | Sum of the dice showing that number |
| Three of a kind | At least 3 dice with the same value | Sum of **all** five dice |
| Four of a kind | At least 4 dice with the same value | Sum of **all** five dice |
| Full house | Exactly 3 of one value and 2 of another (five of a kind does **not** count) | 25 |
| Small straight | 4 consecutive values (such as 1-2-3-4) | 30 |
| Large straight | 5 consecutive values (1-2-3-4-5 or 2-3-4-5-6) | 40 |
| Yahtzee | All 5 dice the same | 50 |
| Chance | Any dice | Sum of all five dice |

* If the **Ones to Sixes** subtotal is **63 or more**, the player earns an **upper bonus of 35**.
* To keep it simple, there are no extra Yahtzee bonuses and no Joker rule.
* The final score is the sum of all categories plus the bonus.

**Reference check.**

| Dice | Category | Expected score |
|---|---|---|
| 3 3 3 5 6 | Threes | 9 |
| 3 3 3 5 6 | Three of a kind | 20 |
| 3 3 3 5 6 | Four of a kind | 0 |
| 3 3 3 5 6 | Full house | 0 |
| 2 2 5 5 5 | Full house | 25 |
| 2 2 5 5 5 | Three of a kind | 19 |
| 1 2 3 4 6 | Small straight | 30 |
| 1 2 3 4 6 | Large straight | 0 |
| 1 2 3 3 4 | Small straight | 30 (duplicates are fine) |
| 2 3 4 5 6 | Large straight | 40 |
| 2 3 4 5 6 | Small straight | 30 |
| 4 4 4 4 4 | Yahtzee | 50 |
| 4 4 4 4 4 | Four of a kind | 20 |
| 4 4 4 4 4 | Full house | 0 |

Upper bonus: scoring three of each number (Ones 3, Twos 6, Threes 9, Fours 12, Fives 15, Sixes 18) gives a subtotal of 63, so the bonus **is** awarded. If Ones is only 2, the subtotal is 62 and the bonus is **not** awarded.

**Possible growth path.** (1) Rolling five dice with holds and the 3-roll limit, (2) scoring for every category, (3) scorecard where each category is used once, the upper bonus, and game end after 13 turns, (4) a hint showing the best category for the current dice, or a computer player.

#### Battleship

**Rules.**

* Each player has a private **10 × 10** grid (rows **A–J**, columns **1–10**) and a fleet of 5 ships: **Carrier (5), Battleship (4), Cruiser (3), Submarine (3), Destroyer (2)**, for 17 ship cells in total.
* Ships are placed **horizontally or vertically**, fully inside the grid, and **cannot overlap** (they may touch).
* Players alternate firing at a cell. The result is **miss**, **hit**, or **sunk** (when the last cell of a ship is hit, and the game says which ship sank).
* Firing at a cell already fired at is illegal (the player does not lose the turn).
* A player wins by sinking all 5 enemy ships (17 hits).
* Computer opponent: places its ships randomly (validly). Level 1 fires at a random unfired cell. Level 2 tries the neighbors of a hit before firing randomly.

**Reference check.**

| Test | Expected |
|---|---|
| Destroyer placed horizontally at A1 | Occupies A1 and A2 |
| Shots against it in order: B5, A1, A1, A2 | miss, hit, **illegal** (repeated shot), **sunk (Destroyer)** |
| Carrier placed horizontally starting at A9 | Illegal (leaves the grid) |
| Cruiser placed vertically starting at A2 (with the Destroyer at A1–A2) | Illegal (overlap at A2) |
| Cruiser placed vertically starting at B2 | Legal (B2, C2, D2) |

**Possible growth path.** (1) Grid and ship placement with validation, (2) firing, hit/miss/sunk, and win detection, (3) computer opponent, (4) smarter computer (hunt mode), game stats, or a replay.

#### Othello

**Rules.**

* The board is **8 × 8**, with columns **a–h** and rows **1–8**. At the start, **d4 and e5 are white**, and **d5 and e4 are black**. **Black moves first**, and players alternate.
* A move places a disc on an empty square so that it **flanks** at least one line of opponent discs between the new disc and another disc of the mover's color, in any of the **8 directions** (horizontal, vertical, and diagonal). All flanked discs in all directions flip to the mover's color.
* A move that flips nothing is illegal.
* If a player has **no legal move**, they **pass**. If neither player can move (or the board is full), the game ends.
* The player with **more discs** wins. Equal counts are a draw.
* Computer opponent: level 1 plays a random legal move. Level 2 plays the move that flips the most discs.

**Reference check.**

| Test | Expected |
|---|---|
| Black's legal moves at the start | Exactly 4: **d3, c4, f5, e6** |
| Black plays d3 | d4 flips to black. Score: black 4, white 1 |
| White's legal moves after that | Exactly 3: **c3, e3, c5** |

**Possible growth path.** (1) Board, starting position, and placing discs, (2) legal-move detection and flipping in all 8 directions, (3) passing, game end, and scoring, (4) the computer opponent, with legal-move highlights.

---

### 2.2 Iteration 1 (8 min)

* Ask for a solution without coding, and select or direct the LLM to the simplest one.
<!-- > What would be your solution or choices to implement iteration 1? I do not want code now, just your reasoning. -->
* Ask to break the solution into smaller tasks.
<!-- > Can you break this solution for iteration 1 into smaller tasks? -->
* Ask to code the tasks (asking for each task will give you a more step-by-step and better understanding of the code, asking for the entire iteration may be overwhelming if you dont have much practice with the programming language).
  - Tip for JavaScript: In your prompt to code, say that all JavaScript code should be in a separate file to make it easier to test later. Ask for the game rules logic to be separate from the user interface code.
<!-- > Without breaking the initial template you created for me earlier, code tasks #1 and #2 for me (please add comments to the code for each task). -->
* Test ruthlessly at every change (yes, you must prompt your LLM to generate tests)
  - Sometimes an LLM may write tests for code it did not write yet (Test-Driven Dev?).
  - Some LLMs are a bit clueless about JavaScript testing configuration. For example, to use Jest it is necessary to use `npm`, and export the JavaScript functions in a certain way. TLDR: You may need to fix the tests the LLM created.
  - Use the reference check for your game as test cases.
<!-- > Create test cases for the code you created in the previous tasks. -->

Even by asking not to break anything, it is still very likely that the LLM broke something. Double-check the code. If you can fix yourself, do it. If not, change the prompt to say it does not work and keep doing it until you finish iteration 1. You can check the Iteration Planning earlier to see if it complies with the proposed features for it.

### 2.3 Iterations 2-4 (8 min each)

Repeat the same steps for iteration 1, but you can experiment here by changing a few things, like:
* If you generated code for the entire iteration at once, now try to generate task by task or a few tasks at a time (or vice-versa).
* If you generated tests one at a time, now try to generate tests only after all tasks for the iteration are done (or vice-versa).
* Ask the LLM to *justify* how it implemented a tricky rule, and compare it with the rules you gave it.

### 2.4 Polishing (Optional)

If you finished earlier, do some polishing on your code. Here are some ideas:
* Better graphics and animations (falling discs, flipping pieces, dice)
* Score of wins/losses across several games
* A smarter computer opponent
* An "undo" button
* Save the game in the browser (`localStorage`)

## 3. Team Reflection & Class Discussion (10 minutes)

1. Did the Project Management and Setup at the beginning help guide the project?
2. How did the planning → LLM-assisted high-level solution → task breakdown → coding → testing cycle influence your development?
3. How accurate or useful were the LLM-generated high-level solutions? Did they require major adjustments?
4. How effectively did your team break large ideas into smaller, implementable tasks?
5. During the iterations, did you code task by task or all of them at once (or both)?  
6. How did writing tests after each iteration affect code quality or confidence?
7. Which rule of your game caused the LLM the most trouble, and how did you catch it? Did the reference check help?
8. Which iteration improved the game the most, and why?

(Optional) Teams may demo their final games and highlight how features evolved across iterations.


## Battleship implementation

Open [battleship.html](battleship.html) in a modern browser. Keep the JavaScript and font files alongside it. The game runs offline, including its local Three.js renderer.

Drag ships from the fleet bank onto the ocean. Click a selected ship again to rotate it, or use Rotate / R. Random placement fills the entire fleet. Undo placement returns the latest ship to the bank before the first shot.

Choose computer Level 1 or Level 2 during setup. Click enemy waters to fire. Ship view opens a deck-level view with drag-to-look, WASD / arrow movement, a ship selector, and Esc to return.

### Tests

Requires Node.js 22 or newer.

```sh
npm ci
npm test
npm run test:coverage
```

Open `coverage/index.html` after the coverage run. Tests exercise gameplay, placement, hover cleanup, 3D scene state, animation sequencing, and first-person controls. The test harness substitutes the GPU renderer and canvas drawing context, so visual appearance requires browser playtesting. Third-party Three.js is excluded from application coverage.

Three.js is bundled locally under its MIT license. The Army font was obtained from the Battleship Online reference supplied for this class activity.


## Online multiplayer

Install dependencies and start the Node game server.

```sh
npm ci
npm start
```

Open `http://localhost:8000/battleship.html`. Choose **Online · two players**, click **Create room**, and share the six-character code. The other player opens the same server, chooses Online, and joins with that code. Each player places five ships and clicks **Ready · lock fleet**. The creator is Player 1 and fires first.

Two tabs can test on one computer. For two devices on the same network, open `http://<server-computer-LAN-IP>:8000/battleship.html` on both devices. For players on different networks, deploy this Node server to a public host that supports WebSockets, then share its HTTPS URL. GitHub Pages alone cannot run the room server. The server respects the host's `PORT` environment variable.

The server owns fleet validation, hit results, repeated-shot checks, and turn order. Opponents receive only enemy cells revealed by hits until the game finishes. Both browsers acknowledge the attack animation before the next shot is enabled.

A disconnected player can refresh the same tab and click **Reconnect**. Their seat is saved in that tab's session storage. Play pauses while a player is disconnected. With REDIS_URL configured, rooms live in shared Redis storage and survive backend restarts. Inactive rooms expire after ten minutes. Local development without Redis uses process memory, which is cleared on restart. **Reset fleet** and **New room** leave the current room and start fresh. **Rematch** keeps both seats and the same room code after both players agree.

`npm run test:coverage` includes the browser game, online client, and Node server. Multiplayer tests connect real WebSocket clients, test two independent browser DOM sessions, play a full game, verify fleet privacy and reconnect behavior, and reject invalid or out-of-turn actions.


## Audio, invitations, and rematches

- **Mute sound / Enable sound** controls synthesized launch, splash, hit, and explosion audio on both the board and battle screens. Audio starts after a user interaction. Mute and animation settings are saved in the browser.
- **Animations** offers Normal, Fast, and Skip. Each player chooses their own speed. Online turn validation still waits for both clients to finish or skip the current shot.
- **Copy invite link** shares only the room code, never a private seat token. Opening the link fills Online mode and the room code. If clipboard access is unavailable, the link appears in a selected field for manual copying. A localhost invite works on the same computer; use a reachable LAN or hosted server URL for other players.
- **Rematch** appears on online end screens. Both players must agree. The server then clears fleets, shots, history, damage, and rescue effects for a new private placement phase in the same room. Player 1 starts again. Round identifiers reject stale commands from the previous game.
- Smoke grows larger and gains a second plume as a ship loses more of its cells. Rescued crew are preserved in Ship view even when sinking animations are skipped.


## Targeting from Ship view

In Ship view, click an enemy grid cell or enter a coordinate such as D5. A white outline marks the selected cell. Click **Fire at D5** to confirm. Dragging changes the camera and never fires. Already-fired cells and firing outside your online turn are rejected. Ship labels display health bars in place of numeric health text.

Classic firing continues to alternate one shot per player. Simultaneous countdown rounds have not been enabled.


Ship view remains first-person during outgoing and incoming missile animations and after impacts. Outgoing missiles launch from the selected surviving player ship. Drag-to-look and movement remain available during combat. Only **Exit Ship view** or **Esc** returns to the board; end-of-game panels preserve the current first-person camera until you exit.


## Shared Redis room storage

Use Redis before running multiple server instances. All instances must use the same **REDIS_URL** and **REDIS_PREFIX**. Production mode refuses to start without REDIS_URL. Local development can still run with in-memory rooms when REDIS_URL is absent.

1. Provision a Redis instance supporting standard Redis TCP/TLS and Pub/Sub.
2. Set **REDIS_URL** to its connection URL, using **rediss://** for TLS.
3. Set **REDIS_PREFIX** to a shared deployment namespace such as **battleship:production**. Use separate namespaces for preview deployments.
4. Set **NODE_ENV=production**, then run **npm start** on your Node/WebSocket host.

For local Redis, copy **.env.example** to **.env** and update the connection URL. npm start loads .env if present. Keep Redis credentials in environment variables or the ignored .env file.

Room fleets, turns, shots, history, pending animation acknowledgements, and rematches are stored together. Optimistic Redis transactions atomically commit one action at a time, preventing concurrent joins or shots from overwriting each other. Pub/Sub notifies every server, and a periodic resync covers missed notifications after a subscription reconnect.

Only sockets remain local to a server. Private fleet snapshots are built per player. Connections have a 75-second lease renewed by heartbeat responses. A normal disconnect releases its seat immediately; an abrupt server failure lets a reconnect recover the seat once the old lease expires. Backend restarts preserve rooms when Redis remains available. Redis durability itself depends on the database provider's persistence configuration.

### Redis integration tests

```sh
TEST_REDIS_URL=redis://127.0.0.1:6379 npm run test:redis
TEST_REDIS_URL=redis://127.0.0.1:6379 npm run test:coverage
```

Tests use unique temporary key prefixes. They exercise real Redis connections and two separate Node processes, including a complete private match and rematch, simultaneous transactions, competing joins, room expiration, backend restart, and abrupt-crash recovery. The Redis-specific cases are explicitly skipped in the ordinary test suite when TEST_REDIS_URL is not supplied.

The hosted game uses Redis Cloud’s **Free — 30 MB** plan in Washington, DC. It has no disk persistence or high availability: active rooms can be lost if Redis restarts. Production and Preview use separate room namespaces.


## Vercel deployment

The Vercel project uses the repository root, **Other** as the framework, and the checked-in **vercel.json**. The build command is **npm run build** and its output directory is **public**. Only the browser HTML, JavaScript, and font are copied into that directory; server files, tests, and credentials stay outside the static site.

The Node function in **api/socket.mjs** exports the existing HTTP/WebSocket server. The **/socket** rewrite reaches that function, and the server accepts both the original and rewritten endpoint paths. The function uses a 300-second maximum duration. Enable Fluid Compute in the Vercel project if it is not already enabled.

Configure these server-only environment variables before deployment:

- **REDIS_URL** — hosted Redis TCP/TLS connection URL, using rediss:// for TLS.
- **REDIS_PREFIX** — shared production namespace, for example battleship:production. Use another namespace for preview deployments.
- **NODE_ENV** — production.

The client automatically reconnects with backoff when a WebSocket reaches its deployment duration limit. Redis restores the private seat and current game. Reconnect stops when the user leaves the room, or when a seat has explicitly moved to another connection.

Run **npm run build** locally to verify the public asset bundle.

Live game: https://vibe-coding-class-activity-board-ga.vercel.app/

The GitHub main branch deploys automatically. Redis is connected through the Vercel integration as a secret environment variable. Connections start lazily during active requests to avoid idle function startup timeouts. Live verification covered two browser sessions, joining, fleet locking, hit/miss/sunk results, repeated-shot rejection, and restoring a seat and history after reload.
