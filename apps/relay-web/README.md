# relay-web
Next.js + Tailwind console for PureGamma Relay (api.puregamma.ai).
## Mock (default)
npm install && npm run build && npm start
## Live Go backend
NEXT_PUBLIC_API_MODE=live GO_RELAY_INTERNAL_URL=http://localhost:8080 npm start
Session cookie HttpOnly SameSite=Lax Secure. Money is BigInt nano-USD. Sensitive inputs use data-mask/data-sensitive/data-rr-block/data-ph-no-capture.
## Test
npm test; npx playwright install chromium; npm run test:e2e
