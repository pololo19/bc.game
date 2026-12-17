/** Production `next start` behind HTTPS (self-signed localhost cert if none given). */
const fs = require('node:fs')
const path = require('node:path')
const https = require('node:https')
const http = require('node:http')
const { execFileSync } = require('node:child_process')
const { parse } = require('node:url')
const next = require('next')

const root = path.resolve(__dirname, '..')
const port = Number(process.env.PORT || 3000)
const httpsOn = process.env.HTTPS !== '0'
const hostname = process.env.HOSTNAME || '0.0.0.0'

function ensureCerts() {
  const keyPath = process.env.HTTPS_KEY
  const certPath = process.env.HTTPS_CERT
  if (keyPath && certPath && fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    return {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    }
  }

  const dir = path.join(root, '.certs')
  const keyFile = path.join(dir, 'localhost-key.pem')
  const certFile = path.join(dir, 'localhost-cert.pem')
  if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
    return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }
  }

  fs.mkdirSync(dir, { recursive: true })
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-keyout',
      keyFile,
      '-out',
      certFile,
      '-days',
      '365',
      '-nodes',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=DNS:localhost,IP:127.0.0.1',
    ],
    { stdio: 'ignore' },
  )
  return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }
}

async function main() {
  const app = next({ dev: false, hostname, port, dir: root })
  await app.prepare()
  const handle = app.getRequestHandler()
  const onRequest = (req, res) => handle(req, res, parse(req.url, true))

  if (!httpsOn) {
    http.createServer(onRequest).listen(port, hostname, () => {
      console.log(`Ready on http://localhost:${port}`)
    })
    return
  }

  let tls
  try {
    tls = ensureCerts()
  } catch (error) {
    console.error('Could not create HTTPS certificates:', error.message)
    console.error('Install OpenSSL, or set HTTPS_KEY and HTTPS_CERT. Falling back to HTTP.')
    http.createServer(onRequest).listen(port, hostname, () => {
      console.log(`Ready on http://localhost:${port}`)
    })
    return
  }

  https.createServer(tls, onRequest).listen(port, hostname, () => {
    console.log(`Ready on https://localhost:${port}`)
  })
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
