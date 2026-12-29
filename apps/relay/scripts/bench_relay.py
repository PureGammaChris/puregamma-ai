#!/usr/bin/env python3
"""TTFT/steady-speed probe placeholder: GET /api/public/benchmarks?format=md"""
import urllib.request, os
print(urllib.request.urlopen(os.environ.get("RELAY","http://localhost:8080")+"/api/public/benchmarks?format=md").read().decode())
