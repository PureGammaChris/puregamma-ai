package store

import (
	"crypto/rand"
	"encoding/hex"
	"sync"
	"time"
)

func ID() string { b := make([]byte, 8); rand.Read(b); return hex.EncodeToString(b) }

type User struct {
	ID, Email, PasswordHash, Tier, Group string
	BalanceNano, ReservedNano            int64
	ReferredBy                           string
}
type APIKey struct {
	ID, UserID, Prefix, Hash, Name string
	Scopes, AllowedModels          []string
	ExpiresAt                      time.Time
	Revoked                        bool
	QuotaNano, UsedNano            int64
}
type Model struct {
	ID, Availability                    string
	ContextWindow, MaxOutput            int
	InputNano, CachedNano, OutputNano   int64 // per 1M tokens, nano-USD
	MixNew, MixCached, MixOutput        float64
}
type Channel struct {
	ID, Name, Protocol, BaseURL, Region string
	Priority, Weight                    int
	SupportsCache                       bool
	TimeoutTTFTMs, TimeoutIdleMs        int
	AllowFallback                       bool
	Status                              string
	CostInput, CostCached, CostOutput   int64
	Load                                float64
	Inflight                            int
}
type ChannelKey struct {
	ID, ChannelID, Secret string
	CooldownUntil         time.Time
}
type Ledger struct {
	RequestID, UserID, KeyID, Type, Idem string
	Amount, BalanceAfter                 int64
}
type RequestMeta struct {
	RequestID, UserID, KeyID, Model, ChannelID string
	Load                                       float64
	Attempts, Status, TTFTMs, GenMs            int
	Prompt, Cached, Completion                 int
	Sell, Cost, Margin                         int64
	UsageSource, Finish                        string
	TS                                         time.Time
}
type Audit struct{ Type, SubjectHash string; TS time.Time }
type AccessReq struct {
	ID, UserID, Kind, Model, Status string
	GPUHours                        int
}
type Batch struct {
	ID, UserID, Status string
	PayloadEnc         []byte
	ExpiresAt          time.Time
	Result             string
	Charge             int64
}

type Store struct {
	Mu          sync.Mutex
	Users       map[string]*User
	ByEmail     map[string]*User
	Keys        map[string]*APIKey // by hash
	Models      map[string]*Model
	Channels    []*Channel
	ChanKeys    map[string][]*ChannelKey
	Ledger      []Ledger
	LedgerIdem  map[string]bool
	Meta        []RequestMeta
	Audits      []Audit
	Access      map[string]*AccessReq
	Unlocked    map[string]bool // userID|model
	Batches     map[string]*Batch
	Redeem      map[string]int64
	RedeemUsed  map[string]bool
	Payments    map[string]bool
	Sticky      map[string]string
	Reservations map[string]*Reservation
	Logs        []string
}
type Reservation struct {
	RequestID, UserID, KeyID string
	Amount                   int64
	Expires                  time.Time
}

func New() *Store {
	s := &Store{Users: map[string]*User{}, ByEmail: map[string]*User{}, Keys: map[string]*APIKey{},
		Models: map[string]*Model{}, ChanKeys: map[string][]*ChannelKey{}, LedgerIdem: map[string]bool{},
		Access: map[string]*AccessReq{}, Unlocked: map[string]bool{}, Batches: map[string]*Batch{},
		Redeem: map[string]int64{}, RedeemUsed: map[string]bool{}, Payments: map[string]bool{},
		Sticky: map[string]string{}, Reservations: map[string]*Reservation{}}
	// nano-USD per 1M: $0.0938 = 93,800,000
	s.Models["deepseek-v4.1-flash-1214-uncensored"] = &Model{ID: "deepseek-v4.1-flash-1214-uncensored", Availability: "live", ContextWindow: 1048576, MaxOutput: 393216, InputNano: 93800000, CachedNano: 3000000, OutputNano: 375000000, MixNew: .041, MixCached: .952, MixOutput: .0072}
	s.Models["kimi-k3.1-pro-uncensored"] = &Model{ID: "kimi-k3.1-pro-uncensored", Availability: "on_request", ContextWindow: 1048576, MaxOutput: 131072, InputNano: 1750000000, CachedNano: 175000000, OutputNano: 8750000000}
	s.Models["glm-5.3-uncensored"] = &Model{ID: "glm-5.3-uncensored", Availability: "on_request", ContextWindow: 1048576, MaxOutput: 131072, InputNano: 105000000, CachedNano: 98800000, OutputNano: 4500000000}
	return s
}
func (m *Model) RealCostNano() int64 {
	return int64(m.MixNew*float64(m.InputNano) + m.MixCached*float64(m.CachedNano) + m.MixOutput*float64(m.OutputNano))
}
func (s *Store) AddLedger(l Ledger) bool {
	if s.LedgerIdem[l.Idem] { return false }
	s.LedgerIdem[l.Idem] = true
	s.Ledger = append(s.Ledger, l)
	return true
}
