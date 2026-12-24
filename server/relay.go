package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha1"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"net"
	"net/netip"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/pion/logging"
	"github.com/pion/turn/v5"
)

// Relay is the STUN and TURN server. STUN tells a device its own public address. TURN passes traffic along for the few
// pairs of devices that can't reach each other. Nobody can use the relay without a password from /ice, and it never
// touches private addresses, so it can't be used to look around the network it runs on.
const (
	passFor     = 12 * time.Hour // longer than anyone plays
	maxRelays   = 32             // from one household. A host with three friends uses about a dozen
	maxLines    = 400            // TCP connections in all
	relaySpeed  = 128 << 10      // bytes a second for each relayed connection. The games need far less
	relayBurst  = 1 << 20
	realm       = "convoy"
	findIPEvery = 5 * time.Minute
)

type Relay struct {
	cfg    Config
	key    []byte
	server *turn.Server
	ip     atomic.Pointer[net.IP]
	stop   chan struct{}
	mu     sync.Mutex
	active map[string]string // who each relay belongs to
	each   map[string]int
}

func (r *Relay) IP() net.IP {
	if p := r.ip.Load(); p != nil {
		return *p
	}
	return nil
}

func (r *Relay) password(user string) string {
	h := hmac.New(sha1.New, r.key) // The usual recipe for TURN. The players' browsers only see the answer.
	h.Write([]byte(user))
	return base64.StdEncoding.EncodeToString(h.Sum(nil))
}

// Servers is what a browser needs to use us, good for half a day.
func (r *Relay) Servers() []any {
	user := fmt.Sprintf("%d:%s", time.Now().Add(passFor).Unix(), hex.EncodeToString(randomBytes(6)))
	at := net.JoinHostPort(r.cfg.Host, strconv.Itoa(r.cfg.TurnPort))
	return []any{
		map[string]any{"urls": []string{"stun:" + at}},
		map[string]any{"urls": []string{"turn:" + at + "?transport=udp", "turn:" + at + "?transport=tcp"}, "username": user, "credential": r.password(user)},
	}
}

func (r *Relay) auth(a *turn.RequestAttributes) (userID string, key []byte, ok bool) {
	when, _, _ := strings.Cut(a.Username, ":")
	until, err := strconv.ParseInt(when, 10, 64)
	left := time.Until(time.Unix(until, 0))
	if err != nil || left < 0 || left > passFor+time.Minute {
		return "", nil, false
	}
	return a.Username, turn.GenerateAuthKey(a.Username, a.Realm, r.password(a.Username)), true
}

func home(a net.Addr) string {
	p, err := netip.ParseAddrPort(a.String())
	if err != nil {
		return a.String()
	}
	return household(p.Addr())
}

func (r *Relay) quota(_, _ string, from net.Addr) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.IP() != nil && r.each[home(from)] < maxRelays
}
func (r *Relay) count(from net.Addr, protocol string, up bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	k := protocol + " " + from.String()
	who, had := r.active[k]
	if up && !had {
		who = home(from)
		r.active[k] = who
		r.each[who]++
	} else if !up && had {
		delete(r.active, k)
		if r.each[who]--; r.each[who] <= 0 {
			delete(r.each, who)
		}
	}
}

func (r *Relay) mayReach(_ net.Addr, to net.IP) bool {
	a, ok := netip.AddrFromSlice(to)
	return ok && (r.cfg.Private || !private(a) || to.Equal(r.IP()))
}

// The public address can change on a home connection, so it's looked up again every few minutes.
func (r *Relay) findIP() {
	var found net.IP
	if r.cfg.PublicIP != "" {
		found = net.ParseIP(r.cfg.PublicIP).To4()
	} else {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		list, err := net.DefaultResolver.LookupIP(ctx, "ip4", r.cfg.Host)
		if err != nil || len(list) == 0 {
			if r.IP() == nil {
				log.Printf("The relay is waiting: %s doesn't lead anywhere yet. Is its DNS record set up?", r.cfg.Host)
			}
			return // Keep the last one.
		}
		found = list[0].To4()
	}
	if found == nil {
		log.Printf("The relay is waiting: PUBLIC_IP should be an address like 203.0.113.7")
		return
	}
	if a, _ := netip.AddrFromSlice(found); private(a) && !r.cfg.Private {
		if r.IP() == nil {
			log.Printf("The relay is waiting: from here, %s leads to an address on the home network. Set PUBLIC_IP to the public one.", r.cfg.Host)
		}
		return
	}
	if !found.Equal(r.IP()) {
		log.Printf("The relay is ready on port %d", r.cfg.TurnPort)
		r.ip.Store(&found)
	}
}

func StartRelay(c Config, key []byte) (*Relay, error) {
	r := &Relay{cfg: c, key: key, stop: make(chan struct{}), active: map[string]string{}, each: map[string]int{}}
	if c.PublicIP != "" && net.ParseIP(c.PublicIP).To4() == nil {
		return nil, errors.New("PUBLIC_IP should be an address like 203.0.113.7")
	}
	port := ":" + strconv.Itoa(c.TurnPort)
	udp, err := net.ListenPacket("udp4", port)
	if err != nil {
		return nil, err
	}
	tcp, err := net.Listen("tcp4", port)
	if err != nil {
		udp.Close()
		return nil, err
	}
	quiet := logging.NewDefaultLoggerFactory()
	quiet.DefaultLogLevel = logging.LogLevelDisabled // Anyone can send us nonsense, and it would fill the disk.
	r.server, err = turn.NewServer(turn.ServerConfig{
		Realm: realm, LoggerFactory: quiet, AuthHandler: r.auth, QuotaHandler: r.quota,
		EventHandler: turn.EventHandler{
			OnAllocationCreated: func(src, _ net.Addr, protocol, _, _ string, _ net.Addr, _ int) { r.count(src, protocol, true) },
			OnAllocationDeleted: func(src, _ net.Addr, protocol, _, _ string) { r.count(src, protocol, false) },
		},
		PacketConnConfigs: []turn.PacketConnConfig{{PacketConn: udp, RelayAddressGenerator: r, PermissionHandler: r.mayReach}},
		ListenerConfigs:   []turn.ListenerConfig{{Listener: &fewLines{Listener: tcp}, RelayAddressGenerator: r, PermissionHandler: r.mayReach}},
	})
	if err != nil {
		udp.Close()
		tcp.Close()
		return nil, err
	}
	r.findIP()
	go func() {
		wait := 30 * time.Second
		for {
			if r.IP() != nil {
				wait = findIPEvery
			}
			select {
			case <-r.stop:
				return
			case <-time.After(wait):
				r.findIP()
			}
		}
	}()
	return r, nil
}

func (r *Relay) Close() { close(r.stop); r.server.Close() }

// ---------- The ports that traffic is passed on from ----------

func (r *Relay) Validate() error { return nil }

func (r *Relay) AllocatePacketConn(turn.AllocateListenerConfig) (net.PacketConn, net.Addr, error) {
	ip := r.IP()
	if ip == nil {
		return nil, nil, errors.New("no public address yet")
	}
	n := r.cfg.RelayHigh - r.cfg.RelayLow + 1
	b := randomBytes(2)
	for i, first := 0, (int(b[0])<<8|int(b[1]))%n; i < n; i++ {
		port := r.cfg.RelayLow + (first+i)%n
		if c, err := net.ListenPacket("udp4", ":"+strconv.Itoa(port)); err == nil {
			return &relayed{PacketConn: c, relay: r, ip: ip, pace: bucket{left: relayBurst, most: relayBurst, rate: relaySpeed, at: time.Now()}}, &net.UDPAddr{IP: ip, Port: port}, nil
		}
	}
	return nil, nil, errors.New("every relay port is busy")
}

// Relaying TCP connections is another feature of TURN. The games don't need it.
func (r *Relay) AllocateListener(turn.AllocateListenerConfig) (net.Listener, net.Addr, error) {
	return nil, nil, errors.New("not offered")
}
func (r *Relay) AllocateConn(turn.AllocateConnConfig) (net.Conn, error) {
	return nil, errors.New("not offered")
}

// relayed is one player's port. When both players are on the relay, one port sends to another on the same machine.
// Many home routers won't let a machine reach itself by its public address, so those packets go straight across inside.
type relayed struct {
	net.PacketConn
	relay *Relay
	ip    net.IP
	mu    sync.Mutex
	pace  bucket
}

func (c *relayed) fits(n int) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.pace.take(time.Now(), float64(n))
}

func (c *relayed) WriteTo(b []byte, to net.Addr) (int, error) {
	u, ok := to.(*net.UDPAddr)
	if !ok || !c.fits(len(b)) {
		return len(b), nil // Dropped, as a busy network would.
	}
	if u.IP.Equal(c.ip) || u.IP.Equal(c.relay.IP()) {
		if u.Port < c.relay.cfg.RelayLow || u.Port > c.relay.cfg.RelayHigh {
			return len(b), nil // Nothing else on this machine is anyone's business.
		}
		u = &net.UDPAddr{IP: net.IPv4(127, 0, 0, 1), Port: u.Port}
	}
	if _, err := c.PacketConn.WriteTo(b, u); err != nil && errors.Is(err, net.ErrClosed) {
		return 0, err
	}
	return len(b), nil
}

func (c *relayed) ReadFrom(b []byte) (int, net.Addr, error) {
	for {
		n, from, err := c.PacketConn.ReadFrom(b)
		if err != nil {
			return n, from, err
		}
		if !c.fits(n) {
			continue
		}
		if u, ok := from.(*net.UDPAddr); ok && u.IP.IsLoopback() {
			from = &net.UDPAddr{IP: c.ip, Port: u.Port}
		}
		return n, from, nil
	}
}

// ---------- A ceiling on TCP connections ----------

type fewLines struct {
	net.Listener
	open atomic.Int32
}
type line struct {
	net.Conn
	once sync.Once
	from *fewLines
}

func (l *fewLines) Accept() (net.Conn, error) {
	for {
		c, err := l.Listener.Accept()
		if err != nil {
			return nil, err
		}
		if l.open.Add(1) <= maxLines {
			return &line{Conn: c, from: l}, nil
		}
		l.open.Add(-1)
		c.Close()
	}
}

// A connection that says nothing for ten minutes is gone. Browsers refresh theirs more often.
func (c *line) Read(b []byte) (int, error) {
	c.Conn.SetReadDeadline(time.Now().Add(10 * time.Minute))
	return c.Conn.Read(b)
}
func (c *line) Close() error {
	c.once.Do(func() { c.from.open.Add(-1) })
	return c.Conn.Close()
}
