"""Pass an unprinted secret to CF as a seekable, anonymous stdin file."""
import os
import subprocess
import sys
import tempfile

account, worker, name = sys.argv[1:]
if os.environ.get('CLOUDFLARE_ACCOUNT_ID', account) != account:
    raise SystemExit('Cloudflare account does not match Worker target')
value = sys.stdin.buffer.read()
if not value:
    raise SystemExit('Empty secret')
# CF requires a regular file. Keep the anonymous descriptor in memory on Linux.
with tempfile.TemporaryFile(dir='/dev/shm') as secret:
    secret.write(value)
    secret.seek(0)
    subprocess.run(['node_modules/.bin/cf', 'workers', 'secrets', 'update', name,
                    '--worker', worker, '--type', 'secret_text', '--text:file', '/dev/stdin'],
                   env={**os.environ, 'CLOUDFLARE_ACCOUNT_ID': account},
                   stdin=secret, stdout=subprocess.DEVNULL, check=True)
