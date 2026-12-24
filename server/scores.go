package main

import (
	"crypto/sha256"
	"database/sql"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"os"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	_ "modernc.org/sqlite"
)

// Scores decides which scores to believe and keeps the best ones.
//
// A game tells the server when a run starts and then how it's going every few seconds. The server times it with its own
// clock. If everything it hears is possible, the score is "watched" and goes in the main table. A score that arrives any
// other way, such as from someone who played offline, only has to be possible, and is always listed apart.
//
// Times are in hundredths of a second, so every score is a whole number.

//go:embed boards.json
var boardsFile []byte

type Board struct {
	ID    string `json:"id"`
	Game  string `json:"game"`
	Name  string `json:"name"`
	Kind  string `json:"kind"`  // "points", where more is better, or "time", where less is
	Least int64  `json:"least"` // nothing below this is possible
	Most  int64  `json:"most"`
	// Points: how fast they can come, as a steady rate a second, with this many at once.
	Rate  float64 `json:"rate,omitempty"`
	Burst float64 `json:"burst,omitempty"`
	// Times: how many times faster than real time the game can run, and if it can be saved and picked up another day.
	Speed float64 `json:"speed,omitempty"`
	Saved bool    `json:"saved,omitempty"`
}

func (b *Board) better(a, than int64) bool {
	if b.Kind == "time" {
		return a < than
	}
	return a > than
}

// The shortest real time in which this score could be made.
func (b *Board) needs(value int64) time.Duration {
	s := 0.0
	if b.Kind == "time" {
		s = float64(value) / 100 / b.Speed
	} else {
		s = math.Max(0, float64(value)-b.Burst) / b.Rate
	}
	return time.Duration(s * float64(time.Second))
}

const (
	quietFor  = 45 * time.Second // a gap longer than this, while a game's clock ran on, means we weren't listening
	jitter    = 5 * time.Second  // messages don't arrive exactly on time
	lateFinal = 7 * 24 * time.Hour
	oldest    = 60 * 24 * time.Hour
	keepRows  = 1000 // and how many are kept, so nobody can fill the disk
	keepBest  = 10   // how many rows a table shows
	lostSaved = 6000 // a reloaded game starts from its last save, so its clock may go back a little
)

// Run is one game being watched.
type Run struct {
	Board, Player  string
	Started, Seen  time.Time
	Value, Unheard int64
	Tokens         float64
	Done           bool
	Doubt          string // why it can't be called watched
}

// hear takes in how a run is going and doubts anything that can't be true.
func (r *Run) hear(b *Board, now time.Time, value int64) {
	gap, rise := now.Sub(r.Seen), value-r.Value
	r.Seen = now
	r.Value = value
	if r.Doubt != "" {
		return
	}
	if b.Kind == "points" {
		r.Tokens = math.Min(b.Burst, r.Tokens+gap.Seconds()*b.Rate)
		switch {
		case rise < 0:
			r.Doubt = "went down"
		case float64(rise) > r.Tokens:
			r.Doubt = "too much at once"
		default:
			r.Tokens -= float64(rise)
			// A short break in the connection is fine, but most of the points have to be heard as they're made.
			if gap > quietFor && rise > 0 {
				if r.Unheard += rise; r.Unheard > r.Value/10+int64(b.Burst/30) {
					r.Doubt = "not heard"
				}
			}
		}
		return
	}
	switch {
	case rise < 0 && (!b.Saved || rise < -lostSaved):
		r.Doubt = "went back in time"
	case b.needs(value) > now.Sub(r.Started)+jitter:
		r.Doubt = "clock too fast"
	case gap > quietFor && rise > 0:
		if r.Unheard += rise; r.Unheard > r.Value/10+1000 {
			r.Doubt = "not heard"
		}
	}
}

type Scores struct {
	db     *sql.DB
	boards []*Board
	byID   map[string]*Board
	mu     sync.Mutex // one change at a time
	page   []byte     // the tables, ready to send
	made   time.Time
	tidied time.Time
	now    func() time.Time
}

func OpenScores(file string) (*Scores, error) {
	db, err := sql.Open("sqlite", "file:"+file+"?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_pragma=synchronous(NORMAL)&_pragma=temp_store(MEMORY)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, board TEXT NOT NULL, player TEXT NOT NULL, started INT NOT NULL, seen INT NOT NULL,
			value INT NOT NULL, unheard INT NOT NULL, tokens REAL NOT NULL, done INT NOT NULL, doubt TEXT NOT NULL) WITHOUT ROWID;
		CREATE INDEX IF NOT EXISTS runs_seen ON runs (board, seen);
		CREATE TABLE IF NOT EXISTS scores (board TEXT NOT NULL, watched INT NOT NULL, player TEXT NOT NULL, value INT NOT NULL, name TEXT NOT NULL,
			at INT NOT NULL, hidden INT NOT NULL DEFAULT 0, PRIMARY KEY (board, watched, player)) WITHOUT ROWID;
		CREATE TABLE IF NOT EXISTS posts (id TEXT PRIMARY KEY, at INT NOT NULL, answer TEXT NOT NULL) WITHOUT ROWID;
		CREATE INDEX IF NOT EXISTS posts_at ON posts (at);`); err != nil {
		db.Close()
		return nil, err
	}
	s := &Scores{db: db, byID: map[string]*Board{}, now: time.Now}
	if err := json.Unmarshal(boardsFile, &s.boards); err != nil {
		return nil, err
	}
	for _, b := range s.boards {
		s.byID[b.ID] = b
	}
	return s, nil
}

func (s *Scores) Close() { s.db.Close() }
func (s *Scores) Ping() error {
	var n int
	return s.db.QueryRow("SELECT count(*) FROM posts WHERE id = ''").Scan(&n)
}

// ---------- What the games send ----------

var (
	secretShape = regexp.MustCompile(`^[A-Za-z0-9-]{16,64}$`)
	nameShape   = regexp.MustCompile(`^[A-Z0-9]{3}$`)
	badNames    = strings.Fields("ASS A55 AZZ CNT COC COK COX CUK CUM DIC DIK DIX DYK FAG FAP FCK FGT FKU FUC FUK FUQ FUX GAS GYP JAP JEW JIZ KIK KKK KMS KUM KYS NAZ NGR NIG NGA NUT PIS PNS POO PUS RAP SEX SHT SLT SUC SUK TIT TRD TWT VAG WOP WTF 666")
)

// Only a scrambled copy of a player's secret is kept, so nobody who sees the scores could post as them.
func hash(secret string) string {
	h := sha256.Sum256([]byte("convoy player " + secret))
	return hex.EncodeToString(h[:16])
}

func fresh() string { return hex.EncodeToString(randomBytes(16)) }

func (s *Scores) getRun(id string) (*Run, error) {
	r := &Run{}
	var started, seen int64
	err := s.db.QueryRow("SELECT board, player, started, seen, value, unheard, tokens, done, doubt FROM runs WHERE id = ?", id).
		Scan(&r.Board, &r.Player, &started, &seen, &r.Value, &r.Unheard, &r.Tokens, &r.Done, &r.Doubt)
	r.Started, r.Seen = time.UnixMilli(started), time.UnixMilli(seen)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return r, err
}
func (s *Scores) putRun(id string, r *Run) error {
	_, err := s.db.Exec("INSERT OR REPLACE INTO runs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", id, r.Board, r.Player, r.Started.UnixMilli(), r.Seen.UnixMilli(), r.Value, r.Unheard, r.Tokens, r.Done, r.Doubt)
	return err
}

func (s *Scores) tidy(now time.Time) {
	if now.Sub(s.tidied) < time.Hour {
		return
	}
	s.tidied = now
	for _, b := range s.boards {
		keep := lateFinal
		if b.Saved {
			keep = oldest
		}
		s.db.Exec("DELETE FROM runs WHERE board = ? AND seen < ?", b.ID, now.Add(-keep).UnixMilli())
		for _, watched := range []bool{true, false} {
			order := "DESC"
			if b.Kind == "time" {
				order = "ASC"
			}
			s.db.Exec("DELETE FROM scores WHERE board = ?1 AND watched = ?2 AND player NOT IN (SELECT player FROM scores WHERE board = ?1 AND watched = ?2 ORDER BY value "+order+", at LIMIT ?3)", b.ID, watched, keepRows)
		}
	}
	s.db.Exec("DELETE FROM posts WHERE at < ?", now.Add(-oldest).UnixMilli())
}

func broken(w http.ResponseWriter) { refuse(w, http.StatusInternalServerError, "scores") }

// POST /runs: a game has started.
func (s *Scores) Start(l *Limits) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var in struct{ Board, Player string }
		if !read(w, r, &in) {
			return
		}
		b := s.byID[in.Board]
		if b == nil || !secretShape.MatchString(in.Player) {
			refuse(w, http.StatusBadRequest, "run")
			return
		}
		if !l.Allow("run", caller(r), 0.2, 40) {
			refuse(w, http.StatusTooManyRequests, "slow down")
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		now, id := s.now(), fresh()
		s.tidy(now)
		if s.putRun(id, &Run{Board: b.ID, Player: hash(in.Player), Started: now, Seen: now, Tokens: b.Burst}) != nil {
			broken(w)
			return
		}
		reply(w, map[string]string{"run": id})
	}
}

// POST /runs/{id}: how it's going.
func (s *Scores) Beat(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Value int64
		Done  bool
	}
	if !read(w, r, &in) {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	id := r.PathValue("id")
	run, err := s.getRun(id)
	if err != nil {
		broken(w)
		return
	}
	if run == nil {
		refuse(w, http.StatusNotFound, "run")
		return
	}
	if !run.Done {
		if b := s.byID[run.Board]; in.Value < 0 || in.Value > b.Most {
			run.Doubt = "out of range"
		} else {
			run.hear(b, s.now(), in.Value)
		}
		run.Done = in.Done
		if s.putRun(id, run) != nil {
			broken(w)
			return
		}
	}
	reply(w, map[string]bool{"watched": run.Doubt == ""})
}

type Post struct {
	ID      string `json:"id"` // made by the browser, so a score sent twice counts once
	Board   string `json:"board"`
	Player  string `json:"player"`
	Name    string `json:"name"`
	Value   int64  `json:"value"`
	Seconds int64  `json:"seconds"` // how long the player's own clock says the run took
	At      int64  `json:"at"`      // when they say it ended
	Run     string `json:"run,omitempty"`
}
type Answer struct {
	Watched bool  `json:"watched"`
	Place   int   `json:"place"`
	Best    int64 `json:"best"` // this player's best in the same table, which may be an earlier one
	Record  bool  `json:"record"`
}

// POST /scores: a finished game, sent straight away or days later.
func (s *Scores) Post(l *Limits) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var in Post
		if !read(w, r, &in) {
			return
		}
		b := s.byID[in.Board]
		if b == nil || !secretShape.MatchString(in.ID) || !secretShape.MatchString(in.Player) {
			refuse(w, http.StatusBadRequest, "score")
			return
		}
		if !nameShape.MatchString(in.Name) || slices.Contains(badNames, in.Name) {
			refuse(w, http.StatusUnprocessableEntity, "name")
			return
		}
		if in.Value < b.Least || in.Value > b.Most || in.Seconds < 0 || time.Duration(in.Seconds)*time.Second+jitter < b.needs(in.Value) {
			refuse(w, http.StatusUnprocessableEntity, "impossible")
			return
		}
		if !l.Allow("post", caller(r), 0.2, 40) {
			refuse(w, http.StatusTooManyRequests, "slow down")
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		me, now := hash(in.Player), s.now()
		post := hash(in.Player + in.ID)
		var before string
		if s.db.QueryRow("SELECT answer FROM posts WHERE id = ?", post).Scan(&before) == nil {
			reply(w, json.RawMessage(before))
			return
		}
		watched := false
		if in.Run != "" {
			run, err := s.getRun(in.Run)
			if err != nil {
				broken(w)
				return
			}
			if run != nil && run.Board == b.ID && run.Player == me {
				// Still going: either the goodbye got lost and this stands in for it, or the player is carrying on after a win.
				if !run.Done && (b.Kind == "time" || in.Value >= run.Value) {
					run.hear(b, now, in.Value)
				}
				watched = run.Doubt == "" && run.Value == in.Value && now.Sub(run.Seen) < lateFinal
				if run.Done {
					_, err = s.db.Exec("DELETE FROM runs WHERE id = ?", in.Run)
				} else {
					err = s.putRun(in.Run, run)
				}
				if err != nil {
					broken(w)
					return
				}
			}
		}
		at := time.UnixMilli(in.At)
		if at.After(now) || now.Sub(at) > oldest || watched {
			at = now
		}
		a, err := s.keep(b, me, watched, in.Value, in.Name, at)
		if err != nil {
			broken(w)
			return
		}
		text, _ := json.Marshal(a)
		s.db.Exec("INSERT INTO posts VALUES (?, ?, ?)", post, now.UnixMilli(), string(text))
		reply(w, a)
	}
}

// Each player has one row in each table: their best.
func (s *Scores) keep(b *Board, player string, watched bool, value int64, name string, at time.Time) (*Answer, error) {
	a := &Answer{Watched: watched, Best: value, Record: true}
	var old int64
	err := s.db.QueryRow("SELECT value FROM scores WHERE board = ? AND watched = ? AND player = ?", b.ID, watched, player).Scan(&old)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	if err == nil && !b.better(value, old) {
		a.Best, a.Record = old, false
	} else if _, err := s.db.Exec(`INSERT INTO scores (board, watched, player, value, name, at, hidden) VALUES (?1, ?2, ?3, ?4, ?5, ?6, EXISTS (SELECT 1 FROM scores WHERE player = ?3 AND hidden = 1))
		ON CONFLICT DO UPDATE SET value = excluded.value, at = excluded.at`, b.ID, watched, player, value, name, at.UnixMilli()); err != nil {
		return nil, err
	}
	// Changing your initials changes them everywhere.
	if _, err := s.db.Exec("UPDATE scores SET name = ? WHERE player = ?", name, player); err != nil {
		return nil, err
	}
	sign := ">"
	if b.Kind == "time" {
		sign = "<"
	}
	s.page = nil
	err = s.db.QueryRow("SELECT 1 + count(*) FROM scores WHERE board = ? AND watched = ? AND hidden = 0 AND player != ? AND value "+sign+" ?", b.ID, watched, player, a.Best).Scan(&a.Place)
	return a, err
}

// DELETE /scores: a player takes everything of theirs off the tables.
func (s *Scores) Forget(w http.ResponseWriter, r *http.Request) {
	var in struct{ Player string }
	if !read(w, r, &in) {
		return
	}
	if !secretShape.MatchString(in.Player) {
		refuse(w, http.StatusBadRequest, "player")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	me := hash(in.Player)
	_, err1 := s.db.Exec("DELETE FROM scores WHERE player = ?", me)
	_, err2 := s.db.Exec("DELETE FROM runs WHERE player = ?", me)
	if err1 != nil || err2 != nil {
		broken(w)
		return
	}
	s.page = nil
	reply(w, map[string]bool{"ok": true})
}

// ---------- The tables ----------

type Row struct {
	Name  string `json:"name"`
	Value int64  `json:"value"`
	Day   string `json:"day"`
}
type Table struct {
	ID      string `json:"id"`
	Game    string `json:"game"`
	Name    string `json:"name,omitempty"`
	Kind    string `json:"kind"`
	Watched []Row  `json:"watched"`
	Offline []Row  `json:"offline"`
}

func (s *Scores) rows(b *Board, watched bool) ([]Row, error) {
	order := "DESC"
	if b.Kind == "time" {
		order = "ASC"
	}
	q, err := s.db.Query("SELECT name, value, at FROM scores WHERE board = ? AND watched = ? AND hidden = 0 ORDER BY value "+order+", at LIMIT ?", b.ID, watched, keepBest)
	if err != nil {
		return nil, err
	}
	defer q.Close()
	out := []Row{}
	for q.Next() {
		var r Row
		var at int64
		if err := q.Scan(&r.Name, &r.Value, &at); err != nil {
			return nil, err
		}
		r.Day = time.UnixMilli(at).UTC().Format(time.DateOnly)
		out = append(out, r)
	}
	return out, q.Err()
}

// GET /scores: every table, or just ?board=
func (s *Scores) Tables(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	want := r.URL.Query().Get("board")
	if want == "" && s.page != nil && time.Since(s.made) < 30*time.Second { // Not for long, in case a score was hidden from the command line.
		w.Header().Set("Content-Type", "application/json")
		w.Write(s.page)
		return
	}
	list := []Table{}
	for _, b := range s.boards {
		if want != "" && want != b.ID {
			continue
		}
		t := Table{ID: b.ID, Game: b.Game, Name: b.Name, Kind: b.Kind}
		var err1, err2 error
		t.Watched, err1 = s.rows(b, true)
		t.Offline, err2 = s.rows(b, false)
		if err1 != nil || err2 != nil {
			broken(w)
			return
		}
		list = append(list, t)
	}
	if want != "" {
		if len(list) == 0 {
			refuse(w, http.StatusNotFound, "board")
			return
		}
		reply(w, list[0])
		return
	}
	s.page, _ = json.Marshal(map[string]any{"tables": list})
	s.made = time.Now()
	w.Header().Set("Content-Type", "application/json")
	w.Write(s.page)
}

// ---------- Looking after the tables, from inside the container ----------

func admin(c Config, args []string) error {
	usage := errors.New("try: play list [table]   play hide <player>   play show <player>   play delete <player>")
	s, err := OpenScores(c.Data + "/scores.db")
	if err != nil {
		return err
	}
	defer s.Close()
	if args[0] == "list" {
		q, err := s.db.Query("SELECT board, watched, player, value, name, at, hidden FROM scores WHERE ? IN ('', board) ORDER BY board, watched DESC, value DESC", append(args, "")[1])
		if err != nil {
			return err
		}
		defer q.Close()
		for q.Next() {
			var board, player, name string
			var value, at int64
			var watched, hidden bool
			if err := q.Scan(&board, &watched, &player, &value, &name, &at, &hidden); err != nil {
				return err
			}
			how := map[bool]string{true: "watched", false: "offline"}[watched]
			fmt.Fprintf(os.Stdout, "%-22s %s  %10d  %s  %s  %s%s\n", board, how, value, name, time.UnixMilli(at).UTC().Format("2006-01-02 15:04"), player, map[bool]string{true: "  hidden"}[hidden])
		}
		return q.Err()
	}
	do := map[string]string{
		"hide": "UPDATE scores SET hidden = 1 WHERE player = ?", "show": "UPDATE scores SET hidden = 0 WHERE player = ?", "delete": "DELETE FROM scores WHERE player = ?",
	}[args[0]]
	if do == "" || len(args) != 2 {
		return usage
	}
	r, err := s.db.Exec(do, args[1])
	if err != nil {
		return err
	}
	n, _ := r.RowsAffected()
	fmt.Printf("%d changed\n", n)
	return nil
}
