-- KEYS[1]=balance:{user} KEYS[2]=resv:{request_id} ARGV[1]=amount ARGV[2]=ttl
local bal = tonumber(redis.call('HGET', KEYS[1], 'balance_nano') or '0')
local res = tonumber(redis.call('HGET', KEYS[1], 'reserved_nano') or '0')
local amt = tonumber(ARGV[1])
if bal - res < amt then return 0 end
redis.call('HINCRBY', KEYS[1], 'reserved_nano', amt)
redis.call('SET', KEYS[2], amt, 'EX', tonumber(ARGV[2]))
return 1
