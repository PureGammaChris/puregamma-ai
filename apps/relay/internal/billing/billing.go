package billing

import (
	"errors"
	"time"

	"puregamma/relay/internal/store"
)

var ErrInsufficient = errors.New("insufficient balance")

// Cost nano-USD: tokens * ratePer1M / 1e6
func Cost(prompt, cached, completion int, in, cache, out int64) int64 {
	newIn := prompt - cached
	if newIn < 0 { newIn = 0 }
	return (int64(newIn)*in + int64(cached)*cache + int64(completion)*out) / 1000000
}

// Reserve mirrors Redis Lua script in reserve.lua (atomic under store lock locally).
func Reserve(s *store.Store, reqID, userID, keyID string, amount int64) error {
	s.Mu.Lock(); defer s.Mu.Unlock()
	u := s.Users[userID]
	if u == nil || u.BalanceNano-u.ReservedNano < amount { return ErrInsufficient }
	u.ReservedNano += amount
	s.Reservations[reqID] = &store.Reservation{RequestID: reqID, UserID: userID, KeyID: keyID, Amount: amount, Expires: time.Now().Add(10 * time.Minute)}
	return nil
}
func Settle(s *store.Store, reqID string, charge int64) {
	s.Mu.Lock(); defer s.Mu.Unlock()
	r := s.Reservations[reqID]
	if r == nil { return }
	delete(s.Reservations, reqID)
	u := s.Users[r.UserID]
	u.ReservedNano -= r.Amount
	if u.ReservedNano < 0 { u.ReservedNano = 0 }
	u.BalanceNano -= charge
	s.AddLedger(store.Ledger{RequestID: reqID, UserID: r.UserID, KeyID: r.KeyID, Type: "usage_charge", Idem: reqID + ":usage", Amount: -charge, BalanceAfter: u.BalanceNano})
}
func Reap(s *store.Store) int {
	s.Mu.Lock(); defer s.Mu.Unlock()
	n := 0
	for id, r := range s.Reservations {
		if time.Now().After(r.Expires) {
			s.Users[r.UserID].ReservedNano -= r.Amount
			delete(s.Reservations, id); n++
		}
	}
	return n
}
func Topup(s *store.Store, userID string, amount int64, idem, typ string) bool {
	s.Mu.Lock(); defer s.Mu.Unlock()
	u := s.Users[userID]
	if u == nil || s.LedgerIdem[idem] { return false }
	u.BalanceNano += amount
	return s.AddLedger(store.Ledger{UserID: userID, Type: typ, Idem: idem, Amount: amount, BalanceAfter: u.BalanceNano})
}
