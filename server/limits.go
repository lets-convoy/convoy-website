package main

import (
	"crypto/rand"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"time"
)

// Limits counts how often each address does each thing. A bucket refills at `rate` a second and holds `most`.
type Limits struct {
	mu      sync.Mutex
	buckets map[string]*bucket
	swept   time.Time
}
type bucket struct {
	left, most, rate float64
	at               time.Time
}

func NewLimits() *Limits { return &Limits{buckets: map[string]*bucket{}} }

func (b *bucket) take(now time.Time, n float64) bool {
	b.left = min(b.most, b.left+now.Sub(b.at).Seconds()*b.rate)
	b.at = now
	if b.left < n {
		return false
	}
	b.left -= n
	return true
}

func (l *Limits) Allow(what, who string, rate, most float64) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if now.Sub(l.swept) > time.Minute || len(l.buckets) > 50000 {
		l.swept = now
		for k, b := range l.buckets {
			if b.left+now.Sub(b.at).Seconds()*b.rate >= b.most {
				delete(l.buckets, k)
			}
		}
		if len(l.buckets) > 50000 { // A flood from everywhere at once. Turn strangers away until it passes.
			return false
		}
	}
	k := what + " " + who
	b := l.buckets[k]
	if b == nil {
		b = &bucket{left: most, most: most, rate: rate, at: now}
		l.buckets[k] = b
	}
	return b.take(now, 1)
}

// Addresses that aren't out on the internet: this machine, the home network, Docker, and the like.
var inside = func() (out []netip.Prefix) {
	for _, p := range strings.Fields("0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.0.2.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/3") {
		out = append(out, netip.MustParsePrefix(p))
	}
	return
}()

func private(a netip.Addr) bool {
	a = a.Unmap()
	if !a.IsValid() || !a.IsGlobalUnicast() || a.IsPrivate() {
		return true
	}
	if a.Is6() { // Only real internet addresses, and not the ones that wrap an IPv4 address.
		return !netip.MustParsePrefix("2000::/3").Contains(a) || netip.MustParsePrefix("2002::/16").Contains(a) || netip.MustParsePrefix("2001::/32").Contains(a)
	}
	for _, p := range inside {
		if p.Contains(a) {
			return true
		}
	}
	return false
}

// One household is one caller, so an IPv6 address counts by its network.
func household(a netip.Addr) string {
	a = a.Unmap()
	if a.Is6() {
		p, _ := a.WithZone("").Prefix(64)
		return p.String()
	}
	return a.String()
}

// caller is who a request really came from. Only a proxy on our own network is believed about that, and only about the
// last public address it wrote, because everything before it could have been made up by the caller.
func caller(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return "unknown"
	}
	from, err := netip.ParseAddr(host)
	if err != nil {
		return "unknown"
	}
	if private(from) {
		list := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
		for i := len(list) - 1; i >= 0; i-- {
			a, err := netip.ParseAddr(strings.TrimSpace(list[i]))
			if err != nil {
				break
			}
			from = a
			if !private(a) {
				break
			}
		}
	}
	return household(from)
}

func randomBytes(n int) []byte {
	b := make([]byte, n)
	rand.Read(b)
	return b
}
