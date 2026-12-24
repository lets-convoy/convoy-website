// Convoy's play server: introduces players' devices to each other, passes their traffic on when they can't
// connect directly (STUN and TURN), and keeps the high scores. The games work without it. See README.md.
package main

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
)

type Config struct {
	Addr      string   // where the web part listens
	Data      string   // folder for the scores and the secret
	Host      string   // the name players reach us by, such as play.example.com
	PublicIP  string   // only needed if Host doesn't lead to this network's public address
	Origins   []string // the websites whose pages may use this server
	TurnPort  int
	RelayLow  int
	RelayHigh int
	Private   bool // lets the relay reach private addresses. Only for tests
}

func env(name, or string) string {
	if v := strings.TrimSpace(os.Getenv(name)); v != "" {
		return v
	}
	return or
}

func readConfig() (Config, error) {
	c := Config{
		Addr: env("HTTP_ADDR", ":8080"), Data: env("DATA_DIR", "/data"),
		Host: env("PLAY_HOST", ""), PublicIP: env("PUBLIC_IP", ""), Private: env("RELAY_PRIVATE_FOR_TESTS", "") == "1",
	}
	for _, o := range strings.Split(env("ORIGINS", "https://letsconvoy.dev"), ",") {
		if o = strings.TrimRight(strings.TrimSpace(o), "/"); o != "" {
			c.Origins = append(c.Origins, strings.ToLower(o))
		}
	}
	var err error
	if c.TurnPort, err = strconv.Atoi(env("TURN_PORT", "3478")); err != nil {
		return c, fmt.Errorf("TURN_PORT should be a number")
	}
	low, high, ok := strings.Cut(env("RELAY_PORTS", "49160-49259"), "-")
	a, err1 := strconv.Atoi(low)
	b, err2 := strconv.Atoi(high)
	if !ok || err1 != nil || err2 != nil || a < 1024 || b > 65535 || a > b {
		return c, fmt.Errorf("RELAY_PORTS should look like 49160-49259")
	}
	c.RelayLow, c.RelayHigh = a, b
	return c, nil
}

// The secret signs relay passwords. It's made on the first start and never leaves the data folder.
func secret(dir string) ([]byte, error) {
	file := filepath.Join(dir, "secret")
	if b, err := os.ReadFile(file); err == nil && len(b) >= 32 {
		return b, nil
	} else if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	b := []byte(hex.EncodeToString(randomBytes(32)))
	return b, os.WriteFile(file, b, 0o600)
}

type Server struct {
	cfg    Config
	limits *Limits
	peers  *Peers
	relay  *Relay // nil when it's turned off
	scores *Scores
}

func (s *Server) allowed(origin string) bool {
	origin = strings.ToLower(origin)
	for _, o := range s.cfg.Origins {
		if o == origin {
			return true
		}
	}
	return false
}

// Browsers always say which site a page came from. Anything else can claim what it likes, so this only keeps other
// websites out. The limits and the score checks are what guard against everyone else.
func (s *Server) web(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		h, origin := w.Header(), r.Header.Get("Origin")
		h.Set("Vary", "Origin")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Cache-Control", "no-store")
		if s.allowed(origin) {
			h.Set("Access-Control-Allow-Origin", origin)
			h.Set("Access-Control-Allow-Methods", "GET, POST, DELETE")
			h.Set("Access-Control-Allow-Headers", "Content-Type")
			h.Set("Access-Control-Max-Age", "86400")
		} else if origin != "" || r.Method != http.MethodGet {
			refuse(w, http.StatusForbidden, "origin")
			return
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if !s.limits.Allow("web", caller(r), 5, 60) {
			refuse(w, http.StatusTooManyRequests, "slow down")
			return
		}
		next(w, r)
	}
}

func reply(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

func refuse(w http.ResponseWriter, status int, why string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]string{"error": why})
}

// Small, whole, and nothing we don't know.
func read(w http.ResponseWriter, r *http.Request, into any) bool {
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	d.DisallowUnknownFields()
	if d.Decode(into) != nil || d.More() {
		refuse(w, http.StatusBadRequest, "unreadable")
		return false
	}
	return true
}

func (s *Server) routes() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		if s.scores.Ping() != nil {
			refuse(w, http.StatusServiceUnavailable, "scores")
			return
		}
		reply(w, map[string]any{"ok": true, "relay": s.relay != nil && s.relay.IP() != nil})
	})
	m.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { fmt.Fprintln(w, "Convoy's play server.") })
	// PeerJS asks for these two.
	m.HandleFunc("GET /peerjs/id", s.web(s.peers.ID))
	m.HandleFunc("GET /peerjs", s.peers.Connect(s))
	m.HandleFunc("GET /ice", s.web(s.ice))
	m.HandleFunc("GET /scores", s.web(s.scores.Tables))
	m.HandleFunc("POST /runs", s.web(s.scores.Start(s.limits)))
	m.HandleFunc("POST /runs/{id}", s.web(s.scores.Beat))
	m.HandleFunc("POST /scores", s.web(s.scores.Post(s.limits)))
	m.HandleFunc("DELETE /scores", s.web(s.scores.Forget))
	m.HandleFunc("OPTIONS /", s.web(func(http.ResponseWriter, *http.Request) {}))
	return m
}

func (s *Server) ice(w http.ResponseWriter, r *http.Request) {
	if s.relay == nil || s.relay.IP() == nil {
		reply(w, map[string]any{"iceServers": []any{}})
		return
	}
	if !s.limits.Allow("ice", caller(r), 0.2, 20) {
		refuse(w, http.StatusTooManyRequests, "slow down")
		return
	}
	reply(w, map[string]any{"iceServers": s.relay.Servers()})
}

func open(c Config) (*Server, error) {
	if err := os.MkdirAll(c.Data, 0o700); err != nil {
		return nil, err
	}
	scores, err := OpenScores(filepath.Join(c.Data, "scores.db"))
	if err != nil {
		return nil, fmt.Errorf("the scores in %s won't open: %w", c.Data, err)
	}
	s := &Server{cfg: c, limits: NewLimits(), scores: scores}
	s.peers = NewPeers(s.limits)
	return s, nil
}

func serve(c Config) error {
	s, err := open(c)
	if err != nil {
		return err
	}
	defer s.scores.Close()
	if c.Host == "" {
		log.Print("PLAY_HOST isn't set, so the relay is off. Introductions and high scores still work.")
	} else {
		key, err := secret(c.Data)
		if err != nil {
			return err
		}
		if s.relay, err = StartRelay(c, key); err != nil {
			return err
		}
		defer s.relay.Close()
	}
	web := &http.Server{
		Addr: c.Addr, Handler: s.routes(), MaxHeaderBytes: 16 << 10,
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, IdleTimeout: 2 * time.Minute,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	failed := make(chan error, 1)
	go func() { failed <- web.ListenAndServe() }()
	log.Printf("Ready on %s for %s", c.Addr, strings.Join(c.Origins, ", "))
	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	s.peers.Close()
	end, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return web.Shutdown(end)
}

// For Docker, which has no other way to ask inside this image.
func health(c Config) error {
	_, port, err := net.SplitHostPort(c.Addr)
	if err != nil {
		return err
	}
	r, err := (&http.Client{Timeout: 3 * time.Second}).Get("http://127.0.0.1:" + port + "/health")
	if err != nil {
		return err
	}
	r.Body.Close()
	if r.StatusCode != http.StatusOK {
		return errors.New(r.Status)
	}
	return nil
}

func main() {
	log.SetFlags(log.LstdFlags)
	c, err := readConfig()
	if err == nil {
		switch args := os.Args[1:]; {
		case len(args) == 0:
			err = serve(c)
		case args[0] == "health":
			err = health(c)
		default:
			err = admin(c, args)
		}
	}
	if err != nil {
		log.Fatal(err)
	}
}
