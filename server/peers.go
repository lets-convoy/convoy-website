package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"sync"
	"time"

	"github.com/coder/websocket"
)

// Peers introduces devices to each other, speaking PeerJS's own language so the games can use the PeerJS library as it is.
// It only carries the few messages needed to set up a connection. After that the devices talk directly, or through the relay.
const (
	maxPeers     = 2000
	maxPeersEach = 24          // from one household
	maxMessage   = 64 << 10    // a connection offer is a few KB
	peerQuiet    = time.Minute // PeerJS says something every 5 seconds
	peerWait     = 5 * time.Second
	maxWaiting   = 40 // messages kept for a device that isn't here yet
)

var idShape = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`)

type Message struct {
	Type    string          `json:"type"`
	Src     string          `json:"src,omitempty"`
	Dst     string          `json:"dst,omitempty"`
	Payload json.RawMessage `json:"payload,omitempty"`
}
type peer struct {
	id, token, who string
	out            chan Message
	stop           context.CancelFunc
}
type parked struct {
	m  Message
	at time.Time
}
type Peers struct {
	mu      sync.Mutex
	here    map[string]*peer
	each    map[string]int
	open    int
	waiting map[string][]parked
	limits  *Limits
	done    chan struct{}
}

func NewPeers(l *Limits) *Peers {
	p := &Peers{here: map[string]*peer{}, each: map[string]int{}, waiting: map[string][]parked{}, limits: l, done: make(chan struct{})}
	go func() {
		t := time.NewTicker(time.Second)
		defer t.Stop()
		for {
			select {
			case <-p.done:
				return
			case now := <-t.C:
				p.expire(now)
			}
		}
	}()
	return p
}

func (p *Peers) Close() {
	close(p.done)
	p.mu.Lock()
	defer p.mu.Unlock()
	for _, c := range p.here {
		c.stop()
	}
}

func (p *Peers) ID(w http.ResponseWriter, r *http.Request) {
	fmt.Fprint(w, fresh())
}

// Sends without waiting. A device too slow to take its messages has a dead line.
func (c *peer) send(m Message) {
	select {
	case c.out <- m:
	default:
		c.stop()
	}
}

// Whoever was being called never came.
func (p *Peers) expire(now time.Time) {
	p.mu.Lock()
	defer p.mu.Unlock()
	for dst, list := range p.waiting {
		n := 0
		told := map[string]bool{}
		for n < len(list) && now.Sub(list[n].at) > peerWait {
			src := list[n].m.Src
			if c := p.here[src]; c != nil && !told[src] {
				told[src] = true
				c.send(Message{Type: "EXPIRE", Src: dst, Dst: src})
			}
			n++
		}
		if n == len(list) {
			delete(p.waiting, dst)
		} else {
			p.waiting[dst] = list[n:]
		}
	}
}

func (p *Peers) pass(from *peer, m Message) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.here[from.id] != from {
		return
	}
	m.Src = from.id
	if to := p.here[m.Dst]; to != nil {
		to.send(m)
		return
	}
	if m.Type == "LEAVE" || m.Type == "EXPIRE" {
		return
	}
	// Someone trying one join code after another is guessing.
	if m.Type == "OFFER" && !p.limits.Allow("missed", from.who, 0.5, 60) {
		from.stop()
		return
	}
	if len(p.waiting[m.Dst]) < maxWaiting && len(p.waiting) < maxPeers {
		p.waiting[m.Dst] = append(p.waiting[m.Dst], parked{m, time.Now()})
	}
}

// Answers why not, or an empty string.
func (p *Peers) join(c *peer) string {
	p.mu.Lock()
	defer p.mu.Unlock()
	old := p.here[c.id]
	if old != nil {
		if old.token != c.token {
			return "ID-TAKEN"
		}
		old.stop() // The same device, back on a new line.
	}
	p.here[c.id] = c
	c.send(Message{Type: "OPEN"})
	for _, w := range p.waiting[c.id] {
		c.send(w.m)
	}
	delete(p.waiting, c.id)
	return ""
}

func (p *Peers) leave(c *peer) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.here[c.id] == c {
		delete(p.here, c.id)
	}
}

func (p *Peers) enter(who string) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.open >= maxPeers || p.each[who] >= maxPeersEach {
		return false
	}
	p.open++
	p.each[who]++
	return true
}

func (p *Peers) exit(who string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.open--
	if p.each[who]--; p.each[who] <= 0 {
		delete(p.each, who)
	}
}

func (p *Peers) Connect(s *Server) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		q, who := r.URL.Query(), caller(r)
		if !s.allowed(r.Header.Get("Origin")) {
			refuse(w, http.StatusForbidden, "origin")
			return
		}
		id, token := q.Get("id"), q.Get("token")
		if !idShape.MatchString(id) || !idShape.MatchString(token) {
			refuse(w, http.StatusBadRequest, "id")
			return
		}
		if !p.limits.Allow("connect", who, 1, 40) || !p.enter(who) {
			refuse(w, http.StatusTooManyRequests, "slow down")
			return
		}
		defer p.exit(who)
		ws, err := websocket.Accept(w, r, &websocket.AcceptOptions{InsecureSkipVerify: true}) // The origin was checked above.
		if err != nil {
			return
		}
		defer ws.CloseNow()
		ws.SetReadLimit(maxMessage)
		ctx, stop := context.WithCancel(context.Background())
		defer stop()
		say := func(m Message) error {
			b, _ := json.Marshal(m)
			end, cancel := context.WithTimeout(ctx, 10*time.Second)
			defer cancel()
			return ws.Write(end, websocket.MessageText, b)
		}
		c := &peer{id: id, token: token, who: who, out: make(chan Message, 128), stop: stop}
		if why := p.join(c); why != "" {
			say(Message{Type: why, Payload: json.RawMessage(`{"msg":"ID is taken"}`)})
			ws.Close(websocket.StatusNormalClosure, "")
			return
		}
		defer p.leave(c)
		go func() {
			defer stop()
			for {
				select {
				case <-ctx.Done():
					return
				case m := <-c.out:
					if say(m) != nil {
						return
					}
				}
			}
		}()
		pace := &bucket{left: 200, most: 200, rate: 20, at: time.Now()}
		for {
			end, cancel := context.WithTimeout(ctx, peerQuiet)
			_, b, err := ws.Read(end)
			cancel()
			if err != nil || !pace.take(time.Now(), 1) {
				return
			}
			var m Message
			if json.Unmarshal(b, &m) != nil {
				return
			}
			switch m.Type {
			case "HEARTBEAT":
			case "OFFER", "ANSWER", "CANDIDATE", "LEAVE", "EXPIRE":
				if idShape.MatchString(m.Dst) {
					p.pass(c, m)
				}
			}
		}
	}
}
