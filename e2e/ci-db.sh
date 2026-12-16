#!/usr/bin/env bash
# Runs e2e/db.sh on a GitHub runner, where local Supabase's ports (54320 to
# 54329) aren't always free. Only .github/workflows/e2e.yml runs this. On a
# Mac, run `npm run e2e:db`.
#
# An outgoing connection holds the port Linux picked for it, and for 60
# seconds after it closes (TIME_WAIT). Docker normally listens on every address
# (0.0.0.0), which fails with "address already in use" when any connection
# holds the port. Some of those connections belong to the runner, such as the
# ones it reports results over. They can last the whole job, so waiting doesn't
# always help, and closing them could fail the job.
#
# Listening on 127.0.0.1 alone avoids all of that: a connection to another
# machine holds its port on a different address. The tests only use 127.0.0.1.
set -euo pipefail
cd "$(dirname "$0")/.."

export E2E_DOCKER_NETWORK=e2e_loopback
docker network create \
  --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 \
  "$E2E_DOCKER_NETWORK" > /dev/null

# What holds local Supabase's ports, with the program and the time left.
holders() {
  sudo ss --no-header --tcp --all --numeric --processes --options \
    "sport >= :54320 and sport <= :54329"
}

held=$(holders)
echo "Holding ports 54320 to 54329 before the start: ${held:-nothing}"

if ! npm run e2e:db; then
  echo "::warning::Local Supabase didn't start. Trying once more."
  echo "Holding ports 54320 to 54329 after the failed start:"
  holders
  # Stops the containers that did start, so only other programs are left.
  supabase stop --no-backup || true
  # A closed connection lets go of its port within 60 seconds.
  for _ in $(seq 1 75); do
    held=$(holders)
    [ -z "$held" ] && break
    sleep 1
  done
  echo "Holding them before the second try: ${held:-nothing}"
  npm run e2e:db
fi

echo "Local Supabase's ports:"
docker ps --format '{{.Names}} {{.Ports}}' | grep -- '->'
