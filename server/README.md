# The play server

One small Go program that does three jobs for the games:

- **Introduces devices** that want to play together (it speaks PeerJS's protocol).
- **Helps them connect**: STUN tells a device its own address, and the TURN relay passes the game along when two devices can't reach each other.
- **Keeps the high scores**, in a single SQLite file.

The games never need it. Without it, scores stay in the browser, and online games use PeerJS's free public service.

## Which scores to believe

A browser can say anything, so there are two tables for each game:

- **Live**: the server was listening while the score was made. The game says when it starts and then how it's going every 8 seconds. The server uses its own clock, and the run drops out of this table if points come faster than the game can give them, a timer runs faster than real time, a score goes down, or too much of it happened while the server heard nothing. A break of up to 45 seconds is fine.
- **Played offline**: everything else, such as a game played on a plane and sent later. These are only checked for being possible.

Scores that can't be true are refused. `boards.json` holds the limits for each table.

This stops made-up scores, sped-up clocks and scores sent twice. It doesn't stop everyone: a patient cheater can write a program that reports a believable run in real time. To catch that, the server would have to replay the whole game. Hide such a score by hand instead (below).

There are also limits on how much one internet address can do, on message sizes, on how many rows are kept, and on how much the relay carries. Only pages on the addresses in `ORIGINS` may use it from a browser. The relay needs a password that's made for each visitor and runs out, and it refuses to reach private networks, so nobody can use it to look around yours.

Three games have no table. Trail Boss is puzzles, where the best answer can be copied. Mind the Gap is scored against the people you play with. The long Trail Crew goes on for many visits, and has no single score.

## Running it

`compose.yaml` is ready to be a Portainer stack: Stacks, Add stack, Repository, with this repository's address and the compose path `server/compose.yaml`.

| Setting | |
| --- | --- |
| `PLAY_HOST` | Needed. The name the games reach it by, such as `play.letsconvoy.dev` |
| `PUBLIC_IP` | The server's public internet address. Left empty, it looks up `PLAY_HOST` and keeps checking, for home connections whose address changes |
| `WEB_PORT` | The port your reverse proxy sends visitors to. 8090 unless set |
| `DATA_PATH` | A folder for the scores. A Docker volume unless set. Let Docker create the folder, or make it belong to root |
| `ORIGINS` | The websites that may use it, with commas between. `https://letsconvoy.dev` unless set |

Then:

1. Point the name straight at the server. If it's on Cloudflare, use "DNS only": the relay can't go through their proxy.
2. In the reverse proxy, send the name to `WEB_PORT`, with a certificate and WebSockets on.
3. Let these through the firewall and router to the server: **3478** (UDP and TCP) and **49160 to 49259** (UDP).

`https://<name>/health` answers `{"ok":true,"relay":true}` when all is well.

The site looks for it at `https://play.letsconvoy.dev`. That's in `assets/server.js`.

## Looking after the scores

The container has no shell, so run these on the server itself. `docker ps` shows the container's name.

    docker exec <container> /play list               every table, best first
    docker exec <container> /play list convoy        one table
    docker exec <container> /play hide <player>      take someone off every table, now and later
    docker exec <container> /play show <player>      put them back
    docker exec <container> /play delete <player>    remove their scores

`<player>` is the long code at the end of each line of the list.

Back up the scores by copying the data folder while the container is stopped.

## Working on it

    go test -race ./...

To try it with the site, serve the repository on port 8123 and start the server with `ORIGINS=http://localhost:8123 PLAY_HOST=127.0.0.1 PUBLIC_IP=127.0.0.1 RELAY_PRIVATE_FOR_TESTS=1 DATA_DIR=/tmp/scores HTTP_ADDR=:8099`. Set `window.CONVOY_PLAY_SERVER = 'http://localhost:8099'` before `assets/server.js` loads. `node assets/tests/scores.js` does all this but starting the server. The online games' `tests/online.js` can use it too, with `PLAY=http://localhost:8099`. Never set `RELAY_PRIVATE_FOR_TESTS` on a real server.

When a new game or level gets a score, add its table to `boards.json`. `least` for a timed game is a time nobody can beat, so check with the fastest bot.
