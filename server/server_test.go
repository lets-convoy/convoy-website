package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/pion/logging"
	"github.com/pion/turn/v5"
)

const site = "https://letsconvoy.dev"

type rig struct {
	*testing.T
	s   *Server
	web *httptest.Server
	at  time.Time
	n   int
}

func start(t *testing.T) *rig {
	s, err := open(Config{Data: t.TempDir(), Origins: []string{site}})
	if err != nil {
		t.Fatal(err)
	}
	g := &rig{T: t, s: s, web: httptest.NewServer(s.routes()), at: time.Date(2026, 5, 1, 12, 0, 0, 0, time.UTC)}
	s.scores.now = func() time.Time { return g.at }
	t.Cleanup(func() { g.web.Close(); s.peers.Close(); s.scores.Close() })
	return g
}
func (g *rig) wait(seconds float64) { g.at = g.at.Add(time.Duration(seconds * float64(time.Second))) }
func (g *rig) call(method, path string, body any) (int, map[string]any) {
	b, _ := json.Marshal(body)
	r, _ := http.NewRequest(method, g.web.URL+path, bytes.NewReader(b))
	r.Header.Set("Origin", site)
	g.n++
	r.Header.Set("X-Forwarded-For", fmt.Sprintf("51.%d.1.1", g.n%250)) // Not one busy caller, unless a test means it.
	a, err := http.DefaultClient.Do(r)
	if err != nil {
		g.Fatal(err)
	}
	defer a.Body.Close()
	out := map[string]any{}
	json.NewDecoder(a.Body).Decode(&out)
	return a.StatusCode, out
}
func player(n int) string { return fmt.Sprintf("player-number-%06d", n) }
func (g *rig) run(board string, who int) string {
	code, a := g.call("POST", "/runs", map[string]any{"board": board, "player": player(who)})
	if code != 200 {
		g.Fatal("a run won't start", a)
	}
	return a["run"].(string)
}
func (g *rig) beat(run string, value int64, done bool) bool {
	_, a := g.call("POST", "/runs/"+run, map[string]any{"value": value, "done": done})
	return a["watched"] == true
}
func (g *rig) post(board string, who int, value int64, run string, more ...any) (int, map[string]any) {
	g.n++
	in := map[string]any{"id": fmt.Sprintf("score-number-%06d", g.n), "board": board, "player": player(who), "name": "ABC", "value": value, "seconds": 9999, "at": g.at.UnixMilli(), "run": run}
	for i := 0; i < len(more); i += 2 {
		in[more[i].(string)] = more[i+1]
	}
	return g.call("POST", "/scores", in)
}
func (g *rig) table(board string) (watched, offline []any) {
	_, a := g.call("GET", "/scores?board="+board, nil)
	return a["watched"].([]any), a["offline"].([]any)
}

func TestWatchedRun(t *testing.T) {
	g := start(t)
	run := g.run("convoy", 1)
	for i := int64(1); i <= 6; i++ {
		g.wait(10)
		if !g.beat(run, i*500, i == 6) {
			t.Fatal("an honest run was doubted")
		}
	}
	code, a := g.post("convoy", 1, 3000, run)
	if code != 200 || a["watched"] != true || a["place"] != 1.0 || a["record"] != true {
		t.Fatal(code, a)
	}
	if w, o := g.table("convoy"); len(w) != 1 || len(o) != 0 {
		t.Fatal(w, o)
	}
	// The same run can't be used twice.
	if _, a = g.post("convoy", 1, 3000, run); a["watched"] != false {
		t.Fatal("one run gave two watched scores")
	}
}

func TestCheating(t *testing.T) {
	g := start(t)
	tries := map[string]func() (int, map[string]any){
		"no run at all":            func() (int, map[string]any) { return g.post("convoy", 2, 90000, "") },
		"a made-up run":            func() (int, map[string]any) { return g.post("convoy", 2, 90000, strings.Repeat("a", 32)) },
		"start, then a huge score": func() (int, map[string]any) { r := g.run("convoy", 2); g.wait(5); return g.post("convoy", 2, 90000, r) },
		"a jump in the middle": func() (int, map[string]any) {
			r := g.run("convoy", 2)
			g.wait(10)
			g.beat(r, 40000, false)
			g.wait(10)
			return g.post("convoy", 2, 40100, r)
		},
		"waiting doesn't save it up": func() (int, map[string]any) {
			r := g.run("convoy", 2)
			g.wait(3000)
			return g.post("convoy", 2, 90000, r)
		},
		"a score that goes down": func() (int, map[string]any) {
			r := g.run("convoy", 2)
			g.wait(20)
			g.beat(r, 900, false)
			g.beat(r, 100, false)
			return g.post("convoy", 2, 100, r)
		},
		"changing it at the end": func() (int, map[string]any) {
			r := g.run("convoy", 2)
			g.wait(20)
			g.beat(r, 900, true)
			return g.post("convoy", 2, 1900, r)
		},
		"someone else's run": func() (int, map[string]any) {
			r := g.run("convoy", 3)
			g.wait(20)
			g.beat(r, 900, true)
			return g.post("convoy", 2, 900, r)
		},
		"another table's run": func() (int, map[string]any) {
			r := g.run("last-light", 2)
			g.wait(20)
			g.beat(r, 900, true)
			return g.post("convoy", 2, 900, r)
		},
		"a clock too fast": func() (int, map[string]any) {
			r := g.run("switchback-grade", 2)
			g.wait(3)
			return g.post("switchback-grade", 2, 2000, r)
		},
		"a clock turned back": func() (int, map[string]any) {
			r := g.run("switchback-grade", 2)
			g.wait(30)
			g.beat(r, 2900, false)
			return g.post("switchback-grade", 2, 1800, r)
		},
		"most of it unheard": func() (int, map[string]any) {
			r := g.run("winch-out-mud", 2)
			g.wait(300)
			return g.post("winch-out-mud", 2, 30000, r)
		},
	}
	for what, try := range tries {
		if code, a := try(); code != 200 || a["watched"] != false {
			t.Errorf("%s: %d %v", what, code, a)
		}
	}
	for what, a := range map[string][]any{
		"faster than the truck": {"switchback-grade", int64(1200)}, "no time at all": {"supply-line-gorge", int64(100)},
		"too big": {"convoy", int64(9e9)}, "nothing": {"convoy", int64(0)}, "less than nothing": {"convoy", int64(-5)},
	} {
		if code, _ := g.post(a[0].(string), 2, a[1].(int64), ""); code != 422 {
			t.Errorf("%s: %d", what, code)
		}
	}
	if code, _ := g.post("convoy", 2, 500000, "", "seconds", 60); code != 422 {
		t.Error("half a million points in a minute offline")
	}
	if w, _ := g.table("convoy"); len(w) != 0 {
		t.Error("something got into the main table", w)
	}
}

func TestBrokenConnection(t *testing.T) {
	g := start(t)
	// A few seconds of silence is fine, and so is a long pause.
	r := g.run("winch-out-mud", 1)
	g.wait(60)
	g.beat(r, 1000, false) // Mostly sitting on the pause screen.
	for i := int64(1); i <= 15; i++ {
		g.wait(10)
		g.beat(r, 1000+i*1000, false)
	}
	g.wait(3600)
	g.beat(r, 16100, false)
	if !g.beat(r, 16100, true) {
		t.Error("a pause was held against the player")
	}
	// The last message never arrived, and the score comes in an hour later.
	r = g.run("convoy", 1)
	g.wait(30)
	g.beat(r, 1500, false)
	g.wait(3600)
	if _, a := g.post("convoy", 1, 1700, r); a["watched"] != true {
		t.Error("a lost goodbye", a)
	}
	// But most of a game played without us isn't a live one, even if it's slow enough to be true.
	r = g.run("convoy", 1)
	g.wait(10)
	g.beat(r, 40, false)
	g.wait(60)
	if _, a := g.post("convoy", 1, 340, r); a["watched"] != false {
		t.Error("an unheard game", a)
	}
	// A phone in a pocket, taken out and played on.
	r = g.run("convoy", 1)
	for at := int64(200); at <= 1000; at += 200 {
		g.wait(8)
		g.beat(r, at, false)
		g.wait(600)
		g.beat(r, at, false)
	}
	if _, a := g.post("convoy", 1, 1040, r); a["watched"] != true {
		t.Error("a game with long pauses", a)
	}
	// A saved game goes on another day, from a save a few seconds old.
	r = g.run("supply-line-gorge", 1)
	at := int64(0)
	for day := 0; day < 3; day++ {
		for i := 0; i < 80; i++ {
			g.wait(10)
			at += 1500
			g.beat(r, at, false)
		}
		g.wait(86400)
		at -= 1000
	}
	if _, a := g.post("supply-line-gorge", 1, at, r); a["watched"] != true {
		t.Error("a game over three days", a)
	}
}

func TestLatePostsCountOnce(t *testing.T) {
	g := start(t)
	in := map[string]any{"id": "the-same-score-twice", "board": "last-light", "player": player(1), "name": "JOE", "value": 7000, "seconds": 600, "at": g.at.Add(-72 * time.Hour).UnixMilli()}
	_, a := g.call("POST", "/scores", in)
	_, b := g.call("POST", "/scores", in)
	if fmt.Sprint(a) != fmt.Sprint(b) || a["place"] != 1.0 {
		t.Fatal(a, b)
	}
	_, o := g.table("last-light")
	if len(o) != 1 || o[0].(map[string]any)["day"] != "2026-04-28" {
		t.Fatal("three days ago", o)
	}
	for _, at := range []int64{0, g.at.Add(9000 * time.Hour).UnixMilli(), -5e15, 9e17} { // Clocks set to anything
		if code, _ := g.post("last-light", 1, 8000+at%7, "", "at", at); code != 200 {
			t.Error(at, code)
		}
	}
}

func TestCarryingOn(t *testing.T) {
	g := start(t)
	r := g.run("last-light", 1)
	play := func(from, to int64) {
		for i := int64(1); i <= 10; i++ {
			g.wait(30)
			g.beat(r, from+(to-from)*i/10, false)
		}
	}
	play(0, 7000)
	if _, a := g.post("last-light", 1, 7000, r); a["watched"] != true {
		t.Error("the first night", a)
	}
	play(7000, 12000)
	if _, a := g.post("last-light", 1, 7500, r); a["watched"] != false {
		t.Error("an old score nobody heard", a)
	}
	if _, a := g.post("last-light", 1, 12000, r); a["watched"] != true || a["best"] != 12000.0 {
		t.Error("the second night", a)
	}
	if w, _ := g.table("last-light"); len(w) != 1 {
		t.Error("one player, one row", w)
	}
}

func TestTidying(t *testing.T) {
	g := start(t)
	old, saved := g.run("convoy", 1), g.run("trail-crew", 1)
	for i := 0; i < keepRows+20; i++ {
		g.s.scores.db.Exec("INSERT INTO scores (board, watched, player, value, name, at) VALUES ('convoy', 0, ?, ?, 'ABC', 0)", i, i)
	}
	g.wait(20 * 86400)
	g.run("convoy", 2)
	if code, _ := g.call("POST", "/runs/"+old, map[string]any{"value": 1}); code != 404 {
		t.Error("an old run is still there", code)
	}
	if code, _ := g.call("POST", "/runs/"+saved, map[string]any{"value": 1}); code != 200 {
		t.Error("a saved game was forgotten", code)
	}
	var n, least int
	g.s.scores.db.QueryRow("SELECT count(*), min(value) FROM scores").Scan(&n, &least)
	if n != keepRows || least != 20 {
		t.Error(n, least)
	}
}

func TestTables(t *testing.T) {
	g := start(t)
	for i := 1; i <= 14; i++ {
		g.post("convoy", i, int64(i*100), "")
		g.post("switchback-grade", i, int64(2000+i), "")
	}
	_, o := g.table("convoy")
	if len(o) != 10 || o[0].(map[string]any)["value"] != 1400.0 {
		t.Fatal(o)
	}
	_, o = g.table("switchback-grade")
	if o[0].(map[string]any)["value"] != 2001.0 {
		t.Fatal("the fastest comes first", o)
	}
	if _, a := g.post("convoy", 5, 50, ""); a["record"] != false || a["best"] != 500.0 || a["place"] != 10.0 {
		t.Error("a worse score changes nothing", a)
	}
	g.post("convoy", 5, 9000, "", "name", "NEW")
	_, o = g.table("switchback-grade")
	if o[4].(map[string]any)["name"] != "NEW" {
		t.Error("initials change everywhere", o[4])
	}
	// One hidden player stays hidden, whatever they send.
	g.s.scores.db.Exec("UPDATE scores SET hidden = 1 WHERE player = ?", hash(player(5)))
	g.post("convoy", 5, 99000, "")
	g.post("last-light", 5, 9000, "")
	if _, o = g.table("convoy"); o[0].(map[string]any)["value"] != 1400.0 {
		t.Error("hidden, and back again", o[0])
	}
	if _, o = g.table("last-light"); len(o) != 0 {
		t.Error("hidden, and back on another table")
	}
	g.call("DELETE", "/scores", map[string]any{"player": player(14)})
	if _, o = g.table("convoy"); o[0].(map[string]any)["value"] != 1300.0 {
		t.Error("they asked to be forgotten")
	}
	code, all := g.call("GET", "/scores", nil)
	if code != 200 || len(all["tables"].([]any)) != len(g.s.scores.boards) {
		t.Error(code, all)
	}
	if b, _ := json.Marshal(all); strings.Contains(string(b), hash(player(3))) || strings.Contains(string(b), "player-number") {
		t.Error("the tables give away who is who")
	}
}

func TestDoor(t *testing.T) {
	g := start(t)
	for _, name := range []string{"", "AB", "ABCD", "abc", "A C", "FUK", "<b>", "ÄÄÄ"} {
		if code, _ := g.post("convoy", 1, 100, "", "name", name); code != 422 {
			t.Errorf("%q: %d", name, code)
		}
	}
	try := func(method, path, origin, body string, headers ...string) *http.Response {
		r, _ := http.NewRequest(method, g.web.URL+path, strings.NewReader(body))
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		for i := 0; i < len(headers); i += 2 {
			r.Header.Set(headers[i], headers[i+1])
		}
		a, err := http.DefaultClient.Do(r)
		if err != nil {
			t.Fatal(err)
		}
		a.Body.Close()
		return a
	}
	for what, a := range map[string]*http.Response{
		"another site":            try("GET", "/scores", "https://example.com", ""),
		"another site's question": try("OPTIONS", "/scores", "https://example.com", ""),
		"no site":                 try("POST", "/runs", "", "{}"),
		"another site's socket":   try("GET", "/peerjs?id=a&token=b", "https://example.com", ""),
	} {
		if a.StatusCode != 403 || a.Header.Get("Access-Control-Allow-Origin") != "" {
			t.Error(what, a.StatusCode)
		}
	}
	if a := try("OPTIONS", "/scores", site, ""); a.StatusCode != 204 || a.Header.Get("Access-Control-Allow-Origin") != site {
		t.Error("our own question", a.StatusCode)
	}
	for _, body := range []string{"", "[]", "{", `{"board":"convoy","player":"player-number-1","extra":1}`, `{"board":7}`, `{"board":"nowhere","player":"player-number-000001"}`, `{"board":"convoy","player":"` + strings.Repeat("a", 5000) + `"}`} {
		if a := try("POST", "/runs", site, body); a.StatusCode != 400 {
			t.Error(body[:min(len(body), 30)], a.StatusCode)
		}
	}
	busy := 0
	for i := 0; i < 100; i++ {
		// Making up the start of the list doesn't help.
		if try("GET", "/scores", site, "", "X-Forwarded-For", fmt.Sprintf("9.9.9.%d, 51.7.7.7", i)).StatusCode == 429 {
			busy++
		}
	}
	if busy < 20 {
		t.Error("no limit on one caller", busy)
	}
}

func TestAddresses(t *testing.T) {
	for a, want := range map[string]bool{"192.168.1.4": true, "127.0.0.1": true, "100.64.1.1": true, "169.254.169.254": true, "::1": true, "fe80::1": true, "fd00::1": true, "::ffff:10.0.0.1": true,
		"64:ff9b::a00:1": true, "2002:a00:1::": true, "0.0.0.0": true, "239.1.1.1": true, "255.255.255.255": true, "8.8.8.8": false, "2606:4700::1": false} {
		if private(netip.MustParseAddr(a)) != want {
			t.Error(a)
		}
	}
	r := httptest.NewRequest("GET", "/", nil)
	r.Header.Set("X-Forwarded-For", "1.2.3.4")
	r.RemoteAddr = "51.1.1.1:99"
	if caller(r) != "51.1.1.1" {
		t.Error("believed a stranger")
	}
	r.RemoteAddr = "172.18.0.1:99"
	if caller(r) != "1.2.3.4" {
		t.Error("didn't believe the proxy")
	}
	r.Header.Set("X-Forwarded-For", "2606:4700:1:2:3:4:5:6")
	if caller(r) != "2606:4700:1:2::/64" {
		t.Error(caller(r))
	}
}

// ---------- Introductions ----------

func (g *rig) dial(id, token string) *websocket.Conn {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	c, _, err := websocket.Dial(ctx, strings.Replace(g.web.URL, "http", "ws", 1)+"/peerjs?key=peerjs&id="+id+"&token="+token, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": {site}}})
	if err != nil {
		g.Fatal(err)
	}
	g.Cleanup(func() { c.CloseNow() })
	return c
}
func (g *rig) hears(c *websocket.Conn, want string) Message {
	g.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	_, b, err := c.Read(ctx)
	var m Message
	json.Unmarshal(b, &m)
	if err != nil || m.Type != want {
		g.Fatalf("wanted %s, got %s %v", want, b, err)
	}
	return m
}
func says(c *websocket.Conn, text string) {
	c.Write(context.Background(), websocket.MessageText, []byte(text))
}

func TestIntroductions(t *testing.T) {
	g := start(t)
	host, guest := g.dial("room-ABC", "secret"), g.dial("guest", "t")
	g.hears(host, "OPEN")
	g.hears(guest, "OPEN")
	says(guest, `{"type":"OFFER","dst":"room-ABC","src":"somebody-else","payload":{"sdp":"x"}}`)
	if m := g.hears(host, "OFFER"); m.Src != "guest" || string(m.Payload) != `{"sdp":"x"}` {
		t.Error(m)
	}
	says(host, `{"type":"HEARTBEAT"}`)
	says(host, `{"type":"ANSWER","dst":"guest","payload":1}`)
	g.hears(guest, "ANSWER")
	g.hears(g.dial("room-ABC", "wrong"), "ID-TAKEN")
	// The host reloads: same token, new line.
	again := g.dial("room-ABC", "secret")
	g.hears(again, "OPEN")
	says(guest, `{"type":"OFFER","dst":"room-ABC"}`)
	g.hears(again, "OFFER")
	// Nobody home, and then somebody just in time.
	says(guest, `{"type":"OFFER","dst":"late"}`)
	says(guest, `{"type":"OFFER","dst":"never"}`)
	time.Sleep(200 * time.Millisecond)
	late := g.dial("late", "t")
	g.hears(late, "OPEN")
	g.hears(late, "OFFER")
	if m := g.hears(guest, "EXPIRE"); m.Src != "never" {
		t.Error(m)
	}
}

func TestGuessingCodes(t *testing.T) {
	g := start(t)
	c := g.dial("guesser", "t")
	g.hears(c, "OPEN")
	for i := 0; i < 80; i++ {
		says(c, fmt.Sprintf(`{"type":"OFFER","dst":"room-%d"}`, i))
	}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	if _, _, err := c.Read(ctx); err == nil || ctx.Err() != nil {
		t.Error("still guessing")
	}
}

// ---------- The relay ----------

func relayUp(t *testing.T, ip string) *Relay {
	c := Config{Host: "localhost", PublicIP: ip, TurnPort: 34780, RelayLow: 34800, RelayHigh: 34803}
	r, err := StartRelay(c, []byte("a test secret"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(r.Close)
	return r
}
func (r *Relay) client(t *testing.T, user, pass string) *turn.Client {
	sock, err := net.ListenPacket("udp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	at := fmt.Sprintf("127.0.0.1:%d", r.cfg.TurnPort)
	quiet := logging.NewDefaultLoggerFactory()
	quiet.DefaultLogLevel = logging.LogLevelDisabled
	c, err := turn.NewClient(&turn.ClientConfig{STUNServerAddr: at, TURNServerAddr: at, Conn: sock, Username: user, Password: pass, Realm: realm, LoggerFactory: quiet})
	if err == nil {
		err = c.Listen()
	}
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Close(); sock.Close() })
	return c
}
func (r *Relay) pass() (string, string) {
	m := r.Servers()[1].(map[string]any)
	return m["username"].(string), m["credential"].(string)
}

func TestRelay(t *testing.T) {
	r := relayUp(t, "51.68.1.2") // Not ours, so if anything went the long way around it would never arrive.
	user, pass := r.pass()
	one, two := r.client(t, user, pass), r.client(t, user, pass)
	if a, err := one.SendBindingRequest(); err != nil || !strings.HasPrefix(a.String(), "127.0.0.1:") {
		t.Fatal("STUN", a, err)
	}
	a, err := one.Allocate()
	if err != nil {
		t.Fatal(err)
	}
	b, err := two.Allocate()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(a.LocalAddr().String(), "51.68.1.2:348") {
		t.Fatal(a.LocalAddr())
	}
	// Each lets the other in, then they talk.
	a.WriteTo([]byte("open"), b.LocalAddr())
	b.WriteTo([]byte("hello"), a.LocalAddr())
	buf := make([]byte, 100)
	a.SetReadDeadline(time.Now().Add(3 * time.Second))
	n, from, err := a.ReadFrom(buf)
	if err != nil || string(buf[:n]) != "hello" || from.String() != b.LocalAddr().String() {
		t.Fatal("two players on the relay", n, from, err)
	}
	for _, bad := range []string{"127.0.0.1", "192.168.1.1", "10.0.0.1", "172.17.0.1", "169.254.169.254"} {
		if _, err := a.WriteTo([]byte("x"), &net.UDPAddr{IP: net.ParseIP(bad), Port: 80}); err == nil {
			t.Error("the relay reached", bad)
		}
	}
	// Four ports, two in use.
	for i := 0; i < 2; i++ {
		if _, err := r.client(t, user, pass).Allocate(); err != nil {
			t.Error(err)
		}
	}
	if _, err := r.client(t, user, pass).Allocate(); err == nil {
		t.Error("more relays than ports")
	}
	a.Close()
	time.Sleep(200 * time.Millisecond)
	r.mu.Lock()
	if r.each["127.0.0.1"] != 3 {
		t.Error("lost count", r.each)
	}
	r.mu.Unlock()
}

func TestRelayPasswords(t *testing.T) {
	r := relayUp(t, "51.68.1.2")
	old := fmt.Sprintf("%d:x", time.Now().Add(-time.Minute).Unix())
	forever := fmt.Sprintf("%d:x", time.Now().Add(999*time.Hour).Unix())
	user, _ := r.pass()
	for what, p := range map[string][2]string{"wrong": {user, "guess"}, "run out": {old, r.password(old)}, "too long": {forever, r.password(forever)}, "none": {"", ""}} {
		if _, err := r.client(t, p[0], p[1]).Allocate(); err == nil {
			t.Error("let in with a password that is", what)
		}
	}
}

func TestWriteOwnMachine(t *testing.T) {
	r := relayUp(t, "51.68.1.2")
	c, _, err := r.AllocatePacketConn(turn.AllocateListenerConfig{})
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	spy, _ := net.ListenPacket("udp4", "127.0.0.1:0")
	defer spy.Close()
	c.WriteTo([]byte("x"), &net.UDPAddr{IP: net.ParseIP("51.68.1.2"), Port: spy.LocalAddr().(*net.UDPAddr).Port})
	spy.SetReadDeadline(time.Now().Add(300 * time.Millisecond))
	if _, _, err := spy.ReadFrom(make([]byte, 9)); err == nil {
		t.Error("the relay reached something else on this machine")
	}
}
